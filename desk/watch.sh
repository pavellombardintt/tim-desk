#!/bin/sh
# PROTOTYPE: logs every change of the three sessions to /data/sessions.log, to measure how long they stay up.
# vpn1 = strongSwan IKE_SA with its CHILD_SA, vpn2 = openconnect (Ivanti) tunnel, gcloud = an access token can be printed.
# Under each drop, the last lines of that session's own log (why it went down); a jump of the clock between two
# rounds is the PC asleep, logged so it is not read as session time.
log=/data/sessions.log
prev=""
last=$(date +%s)
went_down() { case "$prev" in *"$1=up"*) case "$now" in *"$1=down"*) return 0 ;; esac ;; esac; return 1; }
while true; do
  t=$(date +%s)
  [ $((t - last)) -gt 120 ] && echo "$(date -Iseconds) pause of $((t - last)) s (PC asleep?)" >> "$log"
  last=$t
  vpn1=down; vpn2=down; gc=down
  swanctl --list-sas --ike tim1 2>/dev/null | grep -q INSTALLED && vpn1=up
  pgrep -x openconnect >/dev/null && ip link show tun1 >/dev/null 2>&1 && vpn2=up
  gcloud auth print-access-token >/dev/null 2>/tmp/gcloud.err && gc=up
  now="vpn1=$vpn1 vpn2=$vpn2 gcloud=$gc"
  if [ "$now" != "$prev" ]; then
    echo "$(date -Iseconds) $now" >> "$log"
    went_down vpn1 && grep -E 'DELETE|DPD check timed out|rekey|XAuth|deleting|DESTROYING' /var/log/charon.log \
      | tail -3 | sed 's/^/  vpn1: /' >> "$log"
    went_down vpn2 && grep -vE '^(Password|Secondary password|Enter)' /tmp/openconnect.out 2>/dev/null \
      | tail -3 | sed 's/^/  vpn2: /' >> "$log"
    went_down gcloud && tail -1 /tmp/gcloud.err | sed 's/^/  gcloud: /' >> "$log"
    prev="$now"
  fi
  sleep 30
done
