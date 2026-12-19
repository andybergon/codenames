#!/bin/bash
# Run from repository root after generation of external indexes.
set -euo pipefail
D=.cache/treats-study
run() {
  local name=$1
  shift
  node scripts/benchmark-play-policy.mjs --comparison-only --output "$D/$name.json" "$@" >"$D/$name.log" 2>&1 || { tail "$D/$name.log"; return 1; }
}
case "$1" in
baseline)
  run preflight --boards 3
  run base --split smoke
  run transfer --split smoke --operative-model minilm-l6
  run conservative --split smoke --operative-model minilm-l6 --multi-tolerance 0
  run bold --split smoke --operative-model minilm-l6 --multi-tolerance 20
  ;;
candidate)
  id=$2
  args=(--model "$id" --index-dir ".cache/embedding-experiments/$id/index")
  run "$id-geometry" --boards 1 "${args[@]}"
  node scripts/derive-similarity-calibration.mjs --reference "$D/base.json" --candidate "$D/$id-geometry.json" --output "$D/$id-scale.json"
  scale=$(jq -r .transform.scale "$D/$id-scale.json")
  offset=$(jq -r .transform.offset "$D/$id-scale.json")
  for pet in minilm-l6 same; do
    run "$id-$pet" --split smoke "${args[@]}" --operative-model "$pet" --similarity-scale "$scale" --similarity-offset "$offset"
  done
  ;;
esac
if [[ $1 == independent ]]; then
  id=$2
  args=(--model bge-small)
  if [[ $id != bge-small ]]; then
    args=(--model "$id" --index-dir ".cache/embedding-experiments/$id/index"
          --similarity-scale "$(jq -r .transform.scale "$D/$id-scale.json")"
          --similarity-offset "$(jq -r .transform.offset "$D/$id-scale.json")")
  fi
  run "$id-mpnet" --split smoke --operative-model mpnet-base "${args[@]}"
fi
if [[ $1 == review ]]; then
  run "review-$2" --split smoke --gemma-review --operative-model "$2"
fi
if [[ $1 == extension ]]; then
  args=(--model bge-small)
  if [[ $2 == blend ]]; then
    id=blend-minilm-l12
    args=(--model "$id" --index-dir ".cache/embedding-experiments/$id/index"
          --similarity-scale "$(jq -r .transform.scale "$D/$id-scale.json")"
          --similarity-offset "$(jq -r .transform.offset "$D/$id-scale.json")")
  elif [[ $2 == review ]]; then
    args+=(--gemma-review)
  fi
  run "$2-$3" --split calibration --board-offset "$3" --boards 24 --operative-model minilm-l6 "${args[@]}"
fi
if [[ $1 == confirm ]]; then
  args=(--model bge-small)
  if [[ $2 == blend ]]; then
    id=blend-minilm-l12
    args=(--model "$id" --index-dir ".cache/embedding-experiments/$id/index"
          --similarity-scale "$(jq -r .transform.scale "$D/$id-scale.json")"
          --similarity-offset "$(jq -r .transform.offset "$D/$id-scale.json")")
  fi
  run "$2-$3-$4" --split calibration --board-offset "$4" --boards 24 --operative-model "$3" "${args[@]}"
fi
