#!/bin/sh
# PROTOTYPE: session watcher in the background, agent-lane proxy in the foreground.
# the VPNs rewrite /etc/resolv.conf and don't always put it back: keep the original for vpn1.sh
cp /etc/resolv.conf /run/resolv.conf.base
/desk/watch.sh &
exec python3 -u /desk/proxy.py
