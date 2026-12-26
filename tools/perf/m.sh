#!/bin/bash
# m.sh <seconds> <script...>: run.sh on the committed game with only my own files over it, so that what others save meanwhile cannot disturb
cd "$(dirname "$(readlink -f "$0")")/../.."
ROOT=$(tools/perf/mine.sh) exec tools/perf/run.sh "$@"
