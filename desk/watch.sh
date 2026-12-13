#!/bin/sh
# PROTOTYPE: logs every change of the three sessions to /data/sessions.log, to measure how long they stay up.
# vpn1 = strongSwan IKE_SA with its CHILD_SA, vpn2 = openconnect (Ivanti) tunnel, gcloud = an access token can be printed.
log=/data/sessions.log
prev=""
while true; do
  vpn1=down; vpn2=down; gc=down
  swanctl --list-sas --ike tim1 2>/dev/null | grep -q INSTALLED && vpn1=up
  pgrep -x openconnect >/dev/null && ip link show tun1 >/dev/null 2>&1 && vpn2=up
  gcloud auth print-access-token >/dev/null 2>&1 && gc=up
  now="vpn1=$vpn1 vpn2=$vpn2 gcloud=$gc"
  if [ "$now" != "$prev" ]; then
    echo "$(date -Iseconds) $now" >> "$log"
    prev="$now"
  fi
  sleep 30
done
