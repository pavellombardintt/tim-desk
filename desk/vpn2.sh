#!/bin/sh
# PROTOTYPE: 2nd level (Ivanti Secure Access) with openconnect --protocol=pulse, through the 1st-level tunnel.
# Asks for the PingID OTP; the 2nd-level password is saved in /data/vpn2.pass and asked again only when the login
# fails. setsid: closing the podman exec terminal sends SIGHUP, which openconnect takes as "log off".
set -e
. /config/desk.env
PASS_FILE=/data/vpn2.pass
swanctl --list-sas --ike tim1 2>/dev/null | grep -q ESTABLISHED || { echo "1st level is down: run vpn1.sh first"; exit 1; }
# strongSwan's table 220 holds the 1st level's default route. Rule 200: the main table, but only for routes more
# specific than a default (Ivanti's split-exclude routes, pinned to the 1st level by the wrapper); rule 210 (set by
# the wrapper while Ivanti is up): Ivanti's default route; rule 220: the 1st level for everything else.
ip rule show | grep -q '^200:' || ip rule add priority 200 lookup main suppress_prefixlength 0
# the 1st level's own packets keep going out of eth0 whatever routes Ivanti pushes (its address from the live SA:
# once a VPN has set its DNS, the gateway's name may not resolve)
gw1=$(swanctl --list-sas --ike tim1 2>/dev/null | awk '$1 == "remote" && $3 == "@" {sub(/\[.*/, "", $4); print $4; exit}')
ip route replace "$gw1/32" via "$(ip route show default dev eth0 | awk '{print $3; exit}')" dev eth0

ask() { printf '%s: ' "$1" >&2; stty -echo; read -r v; stty echo; echo >&2; printf '%s' "$v"; }

connect() {
  # password, OTP, then an empty line that keeps the default if the server asks which old session to kill.
  # No --syslog (the container has none): in the background openconnect keeps writing to /tmp/openconnect.out,
  # where watch.sh reads why the tunnel went down.
  printf '%s\n%s\n\n' "$1" "$2" | setsid -w openconnect --protocol=pulse --interface tun1 --background --timestamp \
    --pid-file /run/openconnect.pid --script /desk/vpnc-wrapper.sh \
    --user "$(echo "$MATRICOLA" | tr '[:lower:]' '[:upper:]')" ${VPN2_SERVERCERT:+--servercert $VPN2_SERVERCERT} \
    "https://$VPN2_SERVER" >/tmp/openconnect.out 2>&1
}

if [ -s "$PASS_FILE" ]; then
  pass=$(cat "$PASS_FILE")
else
  pass=$(ask 'Password VPN 2° livello')
fi
otp=$(ask 'OTP PingID (2° livello)')
if ! connect "$pass" "$otp"; then
  grep -vE '^(Password|Secondary password|Enter)' /tmp/openconnect.out | tail -5
  echo 'Login Ivanti rifiutato: riscrivi la password e un nuovo OTP.'
  pass=$(ask 'Password VPN 2° livello')
  otp=$(ask 'OTP PingID (2° livello)')
  connect "$pass" "$otp" || { tail -5 /tmp/openconnect.out; exit 1; }
fi
umask 077
printf '%s' "$pass" > "$PASS_FILE"
grep -E 'Configured as|expire' /tmp/openconnect.out
