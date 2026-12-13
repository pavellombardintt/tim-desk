#!/bin/sh
# PROTOTYPE: Ivanti's split-exclude routes (and the route to the Ivanti server) belong to the 1st level: give them
# the 1st level's virtual IP as source, so their packets match its IPsec policy instead of leaving eth0 in clear.
vip=$(ip -4 -o addr show dev eth0 | awk '$4 ~ /\/32$/ {sub(/\/32/, "", $4); print $4; exit}')
gw=$(ip route show table 220 default | awk '{print $3; exit}')
gw1=$(swanctl --list-sas --ike tim1 2>/dev/null | awk '$1 == "remote" && $3 == "@" {sub(/\[.*/, "", $4); print $4; exit}')
[ -n "$vip" ] && [ -n "$gw" ] || { echo "1st level is down"; exit 1; }
ip route show via "$gw" dev eth0 | awk '{print $1}' | sort -u | while read -r dst; do
  case "$dst" in default|"$gw1") continue ;; esac
  ip route del "$dst" via "$gw" dev eth0 2>/dev/null
  ip route del "$dst" via "$gw" dev eth0 2>/dev/null
  ip route replace "$dst" via "$gw" dev eth0 src "$vip"
done
