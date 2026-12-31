#!/usr/bin/env python3
"""Prepare the supplied Ikwerre recordings and run a from-scratch VITS workflow."""

import argparse
import csv
import json
import re
import subprocess
import unicodedata
from pathlib import Path


IKWERRE_EXTRA_CHARACTERS = "ẹịọụẸỊỌỤn̄N̄"
TRAIN_SAMPLE_RATE = 22050
REVIEW_MIN_SECONDS_PER_LETTER = 0.025
REVIEW_MAX_SECONDS_PER_LETTER = 0.6


def read_pipe_pairs(csv_path):
    pairs = []
    with csv_path.open(encoding="utf-8-sig") as file:
        for line_number, line in enumerate(file, start=1):
            line = line.rstrip("\r\n")
            if not line:
                continue
            if line == "audio_file|text":
                continue
            separator = line.find("|")
            if separator <= 0:
                raise ValueError(f"{csv_path.name}:{line_number} is not audio|text.")
            audio_name = line[:separator].strip()
            text = unicodedata.normalize("NFC", line[separator + 1:])
            if "|" in text or "\n" in text or not text.strip():
                raise ValueError(
                    f"{csv_path.name}:{line_number} has an empty or unsupported transcript."
                )
            pairs.append((audio_name, text))
    return pairs


def resolve_source_audio(audio_root, audio_name):
    if not re.fullmatch(r"audio/[A-Za-z0-9._-]+\.mp3", audio_name):
        raise ValueError(f"Unexpected audio path in training list: {audio_name!r}")
    path = (audio_root.parent / audio_name).resolve()
    if path.parent != audio_root.resolve():
        raise ValueError(f"Audio path escapes the supplied audio folder: {audio_name!r}")
    return path


def probe_duration(path):
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(result.stdout.strip())


def transcription_length(text):
    return sum(
        1
        for character in text
        if unicodedata.category(character)[0] in {"L", "M"}
    )


def prepare(args):
    source_csv = Path(args.train_csv).resolve()
    audio_root = Path(args.audio_dir).resolve()
    output_root = Path(args.output_dir).resolve()
    wav_directory = output_root / "wavs"
    wav_directory.mkdir(parents=True, exist_ok=True)
    pairs = read_pipe_pairs(source_csv)
    if not pairs:
        raise ValueError(f"No training rows were found in {source_csv}.")
    seen_sources = set()
    metadata_rows = []
    report_rows = []

    for row_number, (audio_name, text) in enumerate(pairs, start=1):
        source = resolve_source_audio(audio_root, audio_name)
        if source in seen_sources:
            raise ValueError(f"Duplicate training audio on row {row_number}: {audio_name}")
        seen_sources.add(source)
        if not source.is_file():
            raise FileNotFoundError(f"Training audio is missing: {source}")

        duration = probe_duration(source)
        letter_count = transcription_length(text)
        seconds_per_letter = duration / letter_count if letter_count else 0
        needs_review = (
            letter_count == 0
            or seconds_per_letter < REVIEW_MIN_SECONDS_PER_LETTER
            or seconds_per_letter > REVIEW_MAX_SECONDS_PER_LETTER
        )
        output_name = f"train-{row_number:04d}.wav"
        output_wav = wav_directory / output_name
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(source),
                "-af",
                "silenceremove=start_periods=1:start_duration=0.1:start_threshold=-45dB:start_silence=0.05:stop_periods=1:stop_duration=0.1:stop_threshold=-45dB:stop_silence=0.08",
                "-ac",
                "1",
                "-ar",
                str(TRAIN_SAMPLE_RATE),
                "-c:a",
                "pcm_s16le",
                str(output_wav),
            ],
            check=True,
        )
        metadata_rows.append((f"wavs/{output_name}", text))
        report_rows.append(
            {
                "row": row_number,
                "source": audio_name,
                "transcript": text,
                "duration_seconds": f"{duration:.3f}",
                "seconds_per_letter": f"{seconds_per_letter:.4f}",
                "needs_manual_review": str(needs_review).lower(),
            }
        )

    with (output_root / "metadata.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, delimiter="|", lineterminator="\n")
        writer.writerow(("audio_file", "text"))
        writer.writerows(metadata_rows)
    with (output_root / "preflight_report.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as file:
        writer = csv.DictWriter(file, fieldnames=report_rows[0].keys())
        writer.writeheader()
        writer.writerows(report_rows)
    print(f"Prepared {len(metadata_rows)} training clips at {output_root}")
    print(f"Review report: {output_root / 'preflight_report.csv'}")
    print(
        "Do not train until every flagged source clip has been listened to "
        "and the transcript/audio pairing has been checked."
    )


def train(args):
    if not args.audio_reviewed:
        raise SystemExit(
            "Training stopped: listen to the flagged clips and rerun with "
            "--audio-reviewed only after checking their transcripts."
        )

    import torch
    from trainer import Trainer, TrainerArgs
    from TTS.config.shared_configs import BaseAudioConfig
    from TTS.tts.configs.shared_configs import BaseDatasetConfig, CharactersConfig
    from TTS.tts.configs.vits_config import VitsConfig
    from TTS.tts.datasets import load_tts_samples
    from TTS.tts.models.vits import Vits
    from TTS.tts.utils.text.tokenizer import TTSTokenizer
    from TTS.utils.audio import AudioProcessor

    if not torch.cuda.is_available():
        raise SystemExit(
            "A CUDA GPU is required for this training run. In Colab choose "
            "Runtime > Change runtime type > T4 GPU, then rerun."
        )

    prepared_root = Path(args.prepared_dir).resolve()
    output_root = Path(args.checkpoint_dir).resolve()
    output_root.mkdir(parents=True, exist_ok=True)
    metadata_path = prepared_root / "metadata.csv"
    if not metadata_path.is_file():
        raise FileNotFoundError(f"Prepared training metadata is missing: {metadata_path}")

    training_texts = [
        text for _audio, text in read_pipe_pairs(metadata_path)
    ]
    vocabulary = sorted(set("".join(training_texts) + IKWERRE_EXTRA_CHARACTERS))
    characters = CharactersConfig(
        characters="".join(vocabulary),
        characters_class="TTS.tts.utils.text.characters.BaseCharacters",
        punctuations="",
        pad="<PAD>",
        eos="<EOS>",
        bos=None,
        blank="<BLNK>",
        is_unique=True,
        is_sorted=False,
    )
    dataset = BaseDatasetConfig(
        formatter="coqui",
        meta_file_train="metadata.csv",
        path=str(prepared_root),
    )
    config = VitsConfig(
        audio=BaseAudioConfig(
            sample_rate=TRAIN_SAMPLE_RATE,
            win_length=1024,
            hop_length=256,
            num_mels=80,
            mel_fmin=0,
            mel_fmax=None,
        ),
        run_name="ikwerre_vits_from_scratch",
        batch_size=8,
        eval_batch_size=4,
        batch_group_size=5,
        num_loader_workers=2,
        num_eval_loader_workers=1,
        run_eval=True,
        epochs=1000,
        text_cleaner=None,
        use_phonemes=False,
        characters=characters,
        compute_input_seq_cache=True,
        print_step=25,
        print_eval=True,
        save_step=500,
        mixed_precision=True,
        output_path=str(output_root),
        datasets=[dataset],
        cudnn_benchmark=False,
    )
    audio_processor = AudioProcessor.init_from_config(config)
    tokenizer, config = TTSTokenizer.init_from_config(config)
    train_samples, eval_samples = load_tts_samples(
        config,
        eval_split=True,
        eval_split_max_size=config.eval_split_max_size,
        eval_split_size=config.eval_split_size,
    )
    if not train_samples or not eval_samples:
        raise RuntimeError("The training split or evaluation split is empty.")

    (output_root / "tokenizer_characters.json").write_text(
        json.dumps(vocabulary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    model = Vits(config, audio_processor, tokenizer)
    trainer = Trainer(
        TrainerArgs(),
        config,
        str(output_root),
        model=model,
        train_samples=train_samples,
        eval_samples=eval_samples,
    )
    trainer.fit()


def generate_test(args):
    from TTS.api import TTS

    checkpoint = Path(args.checkpoint).resolve()
    config_path = Path(args.config).resolve()
    test_csv = Path(args.test_csv).resolve()
    output_root = Path(args.output_dir).resolve()
    vocabulary_path = Path(args.vocabulary).resolve()
    if not checkpoint.is_file() or not config_path.is_file():
        raise FileNotFoundError("Select an existing training checkpoint and config.json.")
    if not vocabulary_path.is_file():
        raise FileNotFoundError(f"Tokenizer character inventory is missing: {vocabulary_path}")
    vocabulary = set(json.loads(vocabulary_path.read_text(encoding="utf-8")))
    samples = read_pipe_pairs(test_csv)
    if not samples:
        raise ValueError(f"No test rows were found in {test_csv}.")
    for index, (_reference_audio, text) in enumerate(samples, start=1):
        unknown = sorted(set(text) - vocabulary)
        if unknown:
            raise ValueError(
                f"Test line {index} contains characters not seen by the trained tokenizer: "
                + ", ".join(repr(character) for character in unknown)
            )

    output_root.mkdir(parents=True, exist_ok=True)
    tts = TTS(
        model_path=str(checkpoint),
        config_path=str(config_path),
        gpu=True,
        progress_bar=False,
    )
    for index, (_reference_audio, text) in enumerate(samples, start=1):
        destination = output_root / f"test-{index:03d}.wav"
        tts.tts_to_file(text=text, file_path=str(destination))
    print(f"Generated {len(samples)} held-out comparison clips in {output_root}")
    print("These candidates are unapproved and are not lesson audio.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    prepare_parser = commands.add_parser("prepare")
    prepare_parser.add_argument("--train-csv", required=True)
    prepare_parser.add_argument("--audio-dir", required=True)
    prepare_parser.add_argument("--output-dir", required=True)
    prepare_parser.set_defaults(run=prepare)

    train_parser = commands.add_parser("train")
    train_parser.add_argument("--prepared-dir", required=True)
    train_parser.add_argument("--checkpoint-dir", required=True)
    train_parser.add_argument("--audio-reviewed", action="store_true")
    train_parser.set_defaults(run=train)

    test_parser = commands.add_parser("generate-test")
    test_parser.add_argument("--checkpoint", required=True)
    test_parser.add_argument("--config", required=True)
    test_parser.add_argument("--vocabulary", required=True)
    test_parser.add_argument("--test-csv", required=True)
    test_parser.add_argument("--output-dir", required=True)
    test_parser.set_defaults(run=generate_test)

    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
