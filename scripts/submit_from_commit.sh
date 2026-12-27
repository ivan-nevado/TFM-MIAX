#!/bin/sh
# Submit a Batch job that runs the code of the current commit on an existing image, without building
# one: the commit is archived to S3 and unpacked over the image's /workspace. Only code changes; the
# image must already have the libraries. The commit is written to every manifest, as with a build.
#
#   scripts/submit_from_commit.sh <job name> <children> <stage> <group> <first_year> <config> [depends-on job id] [ENV=value ...]
#
# Needs AWS_PROFILE and AWS_DEFAULT_REGION. JOB_DEF (default relval-dev-pipeline:11, image 20261217).
set -eu
NAME=$1; N=$2; STAGE=$3; GROUP=$4; YEAR=$5; CONFIG=$6; DEP=${7:-}
[ $# -ge 7 ] && shift 7 || shift 6
BUCKET=${ARTIFACTS_BUCKET:-relval-dev-artifacts-364694604800}
SHA=$(git rev-parse HEAD)
[ -z "$(git status --porcelain -- ml scripts | grep -v '^??' | grep -v figures.py)" ] || { echo "uncommitted changes in ml/ or scripts/" >&2; exit 1; }
aws s3 ls "s3://$BUCKET/code/$SHA.tgz" >/dev/null 2>&1 ||
  git -c core.autocrlf=false archive --format=tar.gz HEAD ml/src ml/configs scripts docs/replication/paper_targets |
  aws s3 cp - "s3://$BUCKET/code/$SHA.tgz" --only-show-errors
ENVS="{\"name\":\"PYTHONPATH\",\"value\":\"/workspace/ml/src\"},{\"name\":\"RELVAL_GIT_COMMIT\",\"value\":\"$SHA\"}"
for kv in "$@"; do ENVS="$ENVS,{\"name\":\"${kv%%=*}\",\"value\":\"${kv#*=}\"}"; done
CMD="set -e; aws s3 cp s3://$BUCKET/code/$SHA.tgz /tmp/code.tgz --only-show-errors; tar xzf /tmp/code.tgz -C /workspace; exec sh scripts/batch_entrypoint.sh $STAGE $GROUP $YEAR 1 $CONFIG"
set -- --job-name "$NAME" --job-queue relval-dev-training --job-definition "${JOB_DEF:-relval-dev-pipeline:11}" \
  --container-overrides "{\"command\":[\"sh\",\"-c\",\"$CMD\"],\"environment\":[$ENVS]}"
[ "$N" -ge 2 ] && set -- "$@" --array-properties "size=$N"
if [ -n "$DEP" ]; then  # one job id, or several separated by commas
  set -- "$@" --depends-on
  for d in $(echo "$DEP" | tr "," " "); do set -- "$@" "jobId=$d"; done
fi
aws batch submit-job "$@" --query jobId --output text
