#!/bin/sh
# Run after every training run: lists every AWS resource of the dev account that bills while it
# exists. After the Batch queue is empty the expected output is "nothing running" in every
# section except S3 and ECR (storage, cents per month).
#
#   AWS_PROFILE=relval sh scripts/aws_idle_check.sh
set -u
export AWS_REGION="${AWS_REGION:-eu-west-1}"
q() { out="$(aws "$@" --output text 2>&1)"; [ -n "$out" ] && echo "$out" || echo "  (none)"; }

echo "== Batch jobs not finished (should be none)"
for s in SUBMITTED PENDING RUNNABLE STARTING RUNNING; do
  aws batch list-jobs --job-queue relval-dev-training --job-status "$s" --query 'jobSummaryList[].[jobName,status]' --output text
done
echo "== Batch compute environment (desired vCPUs should be 0 a few minutes after the queue empties)"
q batch describe-compute-environments --query 'computeEnvironments[].[computeEnvironmentName,computeResources.minvCpus,computeResources.desiredvCpus,computeResources.maxvCpus]'
echo "== EC2 instances (should be none)"
q ec2 describe-instances --filters Name=instance-state-name,Values=pending,running,stopping,stopped --query 'Reservations[].Instances[].[InstanceId,InstanceType,State.Name,InstanceLifecycle]'
echo "== EBS volumes (should be none)"
q ec2 describe-volumes --query 'Volumes[].[VolumeId,Size,State]'
echo "== Elastic IPs, NAT gateways, interface endpoints, load balancers (should be none)"
q ec2 describe-addresses --query 'Addresses[].PublicIp'
q ec2 describe-nat-gateways --filter Name=state,Values=available,pending --query 'NatGateways[].NatGatewayId'
q ec2 describe-vpc-endpoints --filters Name=vpc-endpoint-type,Values=Interface --query 'VpcEndpoints[].ServiceName'
q elbv2 describe-load-balancers --query 'LoadBalancers[].LoadBalancerName'
echo "== ECS services with running tasks (the API; should be none)"
for c in $(aws ecs list-clusters --query 'clusterArns[]' --output text); do
  aws ecs list-services --cluster "$c" --query 'serviceArns[]' --output text
done
echo "== Storage (fixed cost: S3 ~0.023 USD/GB-month, ECR ~0.10 USD/GB-month)"
for b in $(aws s3api list-buckets --query 'Buckets[?starts_with(Name, `relval`)].Name' --output text); do
  printf '  %s: ' "$b"; aws s3 ls "s3://$b" --recursive --summarize | awk '/Total Size/ {printf "%.2f GB\n", $3/1e9}'
done
aws ecr describe-images --repository-name relval-dev/training --query 'imageDetails[].[imageTags[0],imageSizeInBytes]' --output text
