#!/usr/bin/env python3
"""Validate structured quiz JSON files."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path, PurePosixPath
from typing import Any


ROOT = Path(__file__).resolve().parent
GITHUB_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$")
GITHUB_REPO_RE = re.compile(r"^[A-Za-z0-9._-]+$")
GITHUB_BRANCH_RE = re.compile(r"^[A-Za-z0-9._/-]+$")
CODE_LANG_RE = re.compile(r"^[A-Za-z0-9_+#.-]+$")


def load_dotenv_value(name: str) -> str | None:
    value = os.environ.get(name)
    if value:
        return value
    env_path = ROOT / ".env"
    if not env_path.exists():
        return None
    for line in env_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, raw_value = stripped.split("=", 1)
        if key.strip() == name:
            return raw_value.strip().strip('"').strip("'")
    return None


def get_quiz_sets_dir() -> Path:
    value = load_dotenv_value("QUIZ_SETS_DIR")
    if not value:
        raise SystemExit(
            "QUIZ_SETS_DIR is not set. Create .env from .env.example or run with "
            "QUIZ_SETS_DIR=/path/to/quiz_sets."
        )
    return Path(value).expanduser()


def validate_file(path: Path) -> tuple[int, list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return 0, [f"{path}: invalid JSON: {exc}"], warnings

    if data.get("schemaVersion") != 1:
        errors.append(f"{path}: schemaVersion must be 1")
    if not isinstance(data.get("setId"), str) or not data["setId"].strip():
        errors.append(f"{path}: setId is required")
    if not isinstance(data.get("title"), str) or not data["title"].strip():
        errors.append(f"{path}: title is required")

    sections = data.get("sections")
    if not isinstance(sections, list) or not sections:
        errors.append(f"{path}: sections must be a non-empty array")
        return 0, errors, warnings

    question_count = 0
    seen_question_ids: set[str] = set()
    for section_index, section in enumerate(sections, start=1):
        prefix = f"{path}: section {section_index}"
        if not isinstance(section, dict):
            errors.append(f"{prefix}: section must be an object")
            continue
        if not isinstance(section.get("id"), str) or not section["id"].strip():
            errors.append(f"{prefix}: id is required")
        if not (
            isinstance(section.get("title"), str)
            or isinstance(section.get("titleHtml"), str)
            or isinstance(section.get("titleParts"), list)
            or isinstance(section.get("title_parts"), list)
        ):
            errors.append(f"{prefix}: title, titleHtml, or titleParts is required")
        validate_rich_text(section, "title", prefix, errors)
        questions = section.get("questions")
        if not isinstance(questions, list) or not questions:
            errors.append(f"{prefix}: questions must be a non-empty array")
            continue

        for question_index, question in enumerate(questions, start=1):
            qprefix = f"{prefix}, question {question_index}"
            question_count += 1
            if not isinstance(question, dict):
                errors.append(f"{qprefix}: question must be an object")
                continue
            qid = question.get("id")
            if not isinstance(qid, str) or not qid.strip():
                errors.append(f"{qprefix}: id is required")
                continue
            if qid in seen_question_ids:
                errors.append(f"{qprefix}: duplicate id '{qid}'")
            seen_question_ids.add(qid)
            if not (
                isinstance(question.get("label"), str)
                or isinstance(question.get("labelHtml"), str)
                or isinstance(question.get("labelParts"), list)
                or isinstance(question.get("label_parts"), list)
            ):
                errors.append(f"{qprefix}: label, labelHtml, or labelParts is required")
            validate_rich_text(question, "label", qprefix, errors)
            validate_rich_text(question, "hint", qprefix, errors)
            validate_rich_text(question, "explanation", qprefix, errors)

            qtype = question.get("type")
            if qtype not in {"mcq", "mcq_multi", "text", "cloze", "word_order"}:
                errors.append(f"{qprefix}: invalid type '{qtype}'")
                continue

            if qtype in {"mcq", "mcq_multi"}:
                validate_options_question(question, qprefix, errors)
            elif qtype == "cloze":
                validate_cloze_question(question, qprefix, errors)
            elif qtype == "word_order":
                validate_word_order_question(question, qprefix, errors)
            else:
                keywords = question.get("keywords")
                if not isinstance(keywords, list) or not all(
                    isinstance(item, str) and item.strip() for item in keywords
                ):
                    errors.append(f"{qprefix}: text question needs keywords")
                answer_mode = question.get("answerMode")
                if answer_mode is not None and answer_mode not in {
                    "contains_any",
                    "contains_all",
                    "sequence",
                }:
                    errors.append(
                        f"{qprefix}: answerMode must be contains_any, contains_all, or sequence"
                    )

            audio = question.get("audio")
            if audio is not None:
                if not isinstance(audio, str) or not audio.strip():
                    errors.append(f"{qprefix}: audio must be a non-empty string")
                elif not audio.startswith(("http://", "https://", "/")):
                    audio_path = (path.parent / audio).resolve()
                    if not audio_path.exists():
                        warnings.append(f"{qprefix}: audio file not found yet: {audio}")
            audio_title = question.get("audioTitle")
            if audio_title is not None and not isinstance(audio_title, str):
                errors.append(f"{qprefix}: audioTitle must be a string")

            explanation = question.get("explanation")
            if explanation is not None and not isinstance(explanation, str):
                errors.append(f"{qprefix}: explanation must be a string")
            for field in (
                "explanationHtml",
                "explanation_html",
                "hintHtml",
                "hint_html",
                "imageHtml",
                "image_html",
            ):
                value = question.get(field)
                if value is not None and not isinstance(value, str):
                    errors.append(f"{qprefix}: {field} must be a string")

    return question_count, errors, warnings


def validate_manifest(path: Path) -> tuple[list[Path], list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    try:
        manifest = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return [], [f"{path}: invalid JSON: {exc}"], warnings

    if manifest.get("schemaVersion") != 1:
        errors.append(f"{path}: schemaVersion must be 1")
    sets = manifest.get("sets")
    if not isinstance(sets, list) or not sets:
        errors.append(f"{path}: sets must be a non-empty array")
        return [], errors, warnings

    data_paths: list[Path] = []
    seen_ids: set[str] = set()
    for index, entry in enumerate(sets, start=1):
        prefix = f"{path}: set {index}"
        if not isinstance(entry, dict):
            errors.append(f"{prefix}: set entry must be an object")
            continue
        set_id = entry.get("id")
        label = entry.get("label")
        data_url = entry.get("dataUrl")
        if not isinstance(set_id, str) or not set_id.strip():
            errors.append(f"{prefix}: id is required")
        elif set_id in seen_ids:
            errors.append(f"{prefix}: duplicate id '{set_id}'")
        else:
            seen_ids.add(set_id)
        if not isinstance(label, str) or not label.strip():
            errors.append(f"{prefix}: label is required")
        if not isinstance(data_url, str) or not data_url.strip():
            errors.append(f"{prefix}: dataUrl is required")
            continue
        if data_url.startswith(("/", "#")) or ".." in Path(data_url).parts:
            errors.append(f"{prefix}: dataUrl must be a relative manifest path")
            continue
        validate_source(entry.get("source"), data_url, prefix, errors)
        if "://" in data_url or data_url.startswith(("/", "#")):
            warnings.append(f"{prefix}: external/absolute dataUrl not validated: {data_url}")
            continue
        data_path = (path.parent / data_url).resolve()
        if not data_path.exists():
            errors.append(f"{prefix}: dataUrl does not exist: {data_url}")
            continue
        data_paths.append(data_path)
    return data_paths, errors, warnings


def validate_source(source: Any, data_url: str, prefix: str, errors: list[str]) -> None:
    if source is None:
        errors.append(f"{prefix}: source is required")
        return
    if not isinstance(source, dict):
        errors.append(f"{prefix}: source must be an object")
        return
    allowed_fields = {"type", "owner", "repo", "branch", "path"}
    unknown_fields = sorted(set(source) - allowed_fields)
    if unknown_fields:
        errors.append(f"{prefix}: source has unknown fields: {unknown_fields!r}")
    source_type = source.get("type")
    if source_type != "github":
        errors.append(f"{prefix}: source.type must be github")
    for field in ("owner", "repo", "branch", "path"):
        value = source.get(field)
        if not isinstance(value, str) or not value.strip():
            errors.append(f"{prefix}: source.{field} is required")
    owner = source.get("owner")
    if isinstance(owner, str) and owner.strip() and not GITHUB_OWNER_RE.fullmatch(owner):
        errors.append(f"{prefix}: source.owner is not a valid GitHub owner")
    repo = source.get("repo")
    if isinstance(repo, str) and repo.strip() and not GITHUB_REPO_RE.fullmatch(repo):
        errors.append(f"{prefix}: source.repo is not a valid GitHub repo name")
    branch = source.get("branch")
    if isinstance(branch, str) and branch.strip():
        if branch.startswith(("/", ".")) or branch.endswith("/") or ".." in Path(branch).parts:
            errors.append(f"{prefix}: source.branch must be a relative branch name")
        elif not GITHUB_BRANCH_RE.fullmatch(branch):
            errors.append(f"{prefix}: source.branch contains invalid characters")
    path = source.get("path")
    if isinstance(path, str) and (
        path.startswith(("/", "#")) or "://" in path or ".." in Path(path).parts
    ):
        errors.append(f"{prefix}: source.path must be a relative repo path")
    elif isinstance(path, str):
        if not path.startswith("quiz_sets/"):
            errors.append(f"{prefix}: source.path must start with quiz_sets/")
        expected_path = PurePosixPath("quiz_sets", data_url).as_posix()
        if data_url and path != expected_path:
            errors.append(
                f"{prefix}: source.path must match dataUrl as {expected_path!r}"
            )


def validate_rich_text(
    item: dict[str, Any], base_key: str, prefix: str, errors: list[str]
) -> None:
    for key in (f"{base_key}Parts", f"{base_key}_parts"):
        if key not in item:
            continue
        parts = item[key]
        if not isinstance(parts, list) or not parts:
            errors.append(f"{prefix}: {key} must be a non-empty array")
            continue
        for index, part in enumerate(parts, start=1):
            part_prefix = f"{prefix}: {key}[{index}]"
            if not isinstance(part, dict):
                errors.append(f"{part_prefix} must be an object")
                continue
            part_type = part.get("type")
            if part_type == "text":
                if not isinstance(part.get("text"), str):
                    errors.append(f"{part_prefix}.text is required")
            elif part_type == "inlineCode":
                if not isinstance(part.get("code"), str) or not part["code"]:
                    errors.append(f"{part_prefix}.code is required")
            elif part_type == "codeBlock":
                if not isinstance(part.get("code"), str) or not part["code"]:
                    errors.append(f"{part_prefix}.code is required")
                language = part.get("language")
                if language is not None and (
                    not isinstance(language, str)
                    or not language.strip()
                    or not CODE_LANG_RE.fullmatch(language)
                ):
                    errors.append(f"{part_prefix}.language is invalid")
            else:
                errors.append(
                    f"{part_prefix}.type must be text, inlineCode, or codeBlock"
                )


def validate_cloze_question(
    question: dict[str, Any], prefix: str, errors: list[str]
) -> None:
    layout = question.get("layout")
    if layout is not None and layout not in {"list", "passage", "photo_rows", "photo_grid"}:
        errors.append(
            f"{prefix}: layout must be list, passage, photo_rows, or photo_grid"
        )
    items = question.get("items")
    if not isinstance(items, list) or not items:
        errors.append(f"{prefix}: cloze items must be a non-empty array")
        return
    blanks = question.get("blanks")
    if not isinstance(blanks, dict) or not blanks:
        errors.append(f"{prefix}: cloze blanks must be a non-empty object")
        return

    shared_options = question.get("options")
    if shared_options is not None and (
        not isinstance(shared_options, list) or not shared_options
    ):
        errors.append(f"{prefix}: cloze options must be a non-empty array")

    word_bank = question.get("wordBank")
    if word_bank is not None and (
        not isinstance(word_bank, list)
        or not all(isinstance(w, str) and w.strip() for w in word_bank)
    ):
        errors.append(f"{prefix}: wordBank must be an array of non-empty strings")

    referenced_blanks: set[str] = set()
    blank_re = re.compile(r"\{\{([A-Za-z0-9_-]+)\}\}")
    for idx, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            errors.append(f"{prefix}: item {idx} must be an object")
            continue
        template = item.get("template")
        if template is not None:
            if not isinstance(template, str):
                errors.append(f"{prefix}: item {idx} template must be a string")
            else:
                for match in blank_re.finditer(template):
                    bid = match.group(1)
                    referenced_blanks.add(bid)
                    if bid not in blanks:
                        errors.append(f"{prefix}: item {idx} references unknown blank '{bid}'")

    if not referenced_blanks:
        errors.append(f"{prefix}: cloze items must reference at least one blank")

    for bid, blank in blanks.items():
        bprefix = f"{prefix}: blank '{bid}'"
        if not isinstance(blank, dict):
            errors.append(f"{bprefix} must be an object")
            continue
        input_type = blank.get("input", "text")
        if input_type not in {"text", "select", "bank"}:
            errors.append(f"{bprefix}: input must be text, select, or bank")
        answers = blank.get("answers")
        if not isinstance(answers, list) or not answers or not all(
            isinstance(a, str) and a.strip() for a in answers
        ):
            errors.append(f"{bprefix}: answers must be a non-empty array of strings")
        if input_type == "select":
            opts = blank.get("options", shared_options)
            if not isinstance(opts, list) or len(opts) < 2:
                errors.append(f"{bprefix}: select blank requires at least two options")
        if input_type == "bank" and (not isinstance(word_bank, list) or not word_bank):
            errors.append(f"{bprefix}: bank blank requires a non-empty wordBank")


def validate_word_order_question(
    question: dict[str, Any], prefix: str, errors: list[str]
) -> None:
    items = question.get("items")
    if not isinstance(items, list) or not items:
        errors.append(f"{prefix}: word_order items must be a non-empty array")
        return
    for idx, item in enumerate(items, start=1):
        iprefix = f"{prefix}: item {idx}"
        if not isinstance(item, dict):
            errors.append(f"{iprefix} must be an object")
            continue
        tokens = item.get("tokens")
        if not isinstance(tokens, list) or len(tokens) < 2 or not all(
            isinstance(t, str) and t.strip() for t in tokens
        ):
            errors.append(f"{iprefix}: tokens must be an array of at least 2 non-empty strings")


def validate_options_question(
    question: dict[str, Any], prefix: str, errors: list[str]
) -> None:
    options = question.get("options")
    if not isinstance(options, list) or not options:
        errors.append(f"{prefix}: options must be a non-empty array")
        return
    values: set[str] = set()
    for option_index, option in enumerate(options, start=1):
        if not isinstance(option, dict):
            errors.append(f"{prefix}: option {option_index} must be an object")
            continue
        value = option.get("value")
        if not isinstance(value, str) or not value.strip():
            errors.append(f"{prefix}: option {option_index} value is required")
            continue
        values.add(value)
        if not (
            isinstance(option.get("text"), str)
            or isinstance(option.get("html"), str)
            or isinstance(option.get("textParts"), list)
            or isinstance(option.get("text_parts"), list)
        ):
            errors.append(f"{prefix}: option {option_index} needs text, html, or textParts")
        validate_rich_text(option, "text", f"{prefix}: option {option_index}", errors)

    answer = question.get("answer")
    if question.get("type") == "mcq":
        if not isinstance(answer, str) or answer not in values:
            errors.append(f"{prefix}: answer must match one option value")
    else:
        if not isinstance(answer, list) or not answer:
            errors.append(f"{prefix}: answer must be a non-empty array")
            return
        unknown = sorted(set(answer) - values)
        if unknown:
            errors.append(f"{prefix}: answer values not in options: {unknown!r}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", nargs="*")
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()

    paths = [Path(path) for path in args.paths]
    if args.all or not paths:
        manifest_path = get_quiz_sets_dir() / "index.json"
        if not manifest_path.exists():
            print(f"ERROR: quiz set manifest does not exist: {manifest_path}")
            sys.exit(1)
        paths, manifest_errors, manifest_warnings = validate_manifest(manifest_path)
        all_errors = manifest_errors
        all_warnings = manifest_warnings
    else:
        all_errors = []
        all_warnings = []

    total_questions = 0
    for path in paths:
        count, errors, warnings = validate_file(path)
        total_questions += count
        all_errors.extend(errors)
        all_warnings.extend(warnings)

    for warning in all_warnings:
        print(f"WARNING: {warning}")
    for error in all_errors:
        print(f"ERROR: {error}")
    print(f"Validated {len(paths)} JSON quiz set(s), {total_questions} question(s).")
    if all_errors:
        sys.exit(1)


if __name__ == "__main__":
    main()
