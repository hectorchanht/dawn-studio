#!/usr/bin/env bash
# Vercel exit (Strangler Fig cutover): a Worker custom domain can't attach while the hostname still has an
# externally managed DNS record (Cloudflare error 100117). This removes ONLY records that point at Vercel
# (content matches vercel-dns / 76.76.21.x) for the given hostnames, printing each record first so it can be
# recreated (rollback = add the same CNAME back). Idempotent: no Vercel record = nothing to do.
# Usage: CLOUDFLARE_API_TOKEN=... scripts/cf-free-vercel-hostnames.sh host1 [host2 ...]
set -euo pipefail
API=https://api.cloudflare.com/client/v4
auth=(-H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN not set}")
for host in "$@"; do
  apex=$(echo "$host" | awk -F. '{print $(NF-1)"."$NF}')
  zone=$(curl -fsS "${auth[@]}" "$API/zones?name=$apex" | jq -r '.result[0].id // empty')
  if [ -z "$zone" ]; then echo "::error::zone $apex not visible to this token"; exit 1; fi
  recs=$(curl -fsS "${auth[@]}" "$API/zones/$zone/dns_records?name=$host")
  echo "$recs" | jq -c --arg h "$host" '.result[] | select(.content|test("vercel|^76\\.76\\.21\\.")) | {name,type,content,proxied,ttl,id}' |
  while read -r rec; do
    echo "removing Vercel DNS record (rollback: recreate it): $rec"
    id=$(echo "$rec" | jq -r .id)
    curl -fsS -X DELETE "${auth[@]}" "$API/zones/$zone/dns_records/$id" | jq -e .success >/dev/null
  done
  left=$(curl -fsS "${auth[@]}" "$API/zones/$zone/dns_records?name=$host" | jq '[.result[] | select(.content|test("vercel|^76\\.76\\.21\\."))] | length')
  [ "$left" = 0 ] || { echo "::error::$host still has $left Vercel record(s)"; exit 1; }
  echo "$host: no Vercel DNS record left"
done
