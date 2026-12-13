#!/bin/sh
# PROTOTYPE: openconnect's vpnc-script, then the routes it sends outside Ivanti are pinned to the 1st level and
# Ivanti's default route goes to table 100 (rule 210), ahead of the 1st level's table 220.
/usr/share/vpnc-scripts/vpnc-script "$@"
case "$reason" in
  connect)
    /desk/pin-excludes.sh
    ip route replace default dev "$TUNDEV" table 100
    ip rule show | grep -q '^210:' || ip rule add priority 210 lookup 100
    ;;
  disconnect)
    ip rule del priority 210 2>/dev/null
    ip route flush table 100 2>/dev/null
    ;;
esac
