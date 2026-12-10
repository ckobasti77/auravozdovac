#!/usr/bin/env bash
# Build to a scratch .blend and render drafts: run_draft.sh <scratch-dir> <tag> [CAM_...]
set -euo pipefail
cd "$(dirname "$0")/../.."
d="$1"; t="$2"; shift 2
blender -b assets/blender/aura_vozdovac_qwen_backup.blend --python-exit-code 1 --python scripts/blender/aura_build_round06.py -- "$d/wip.blend" 2>&1 | grep -E "ROOMS|TERRACE|OBJECTS|SAVED|Error|error|line " || true
blender -b "$d/wip.blend" --python-exit-code 1 --python scripts/blender/aura_render_qa.py -- "$d/$t" --draft "$@" 2>&1 | grep -E "RENDERED|CONTEXT|Error|line " || true
