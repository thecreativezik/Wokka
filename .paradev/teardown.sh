#!/usr/bin/env bash
# Undoes setup: releases this workspace's dev-server port reservation.
# (Setup starts no background services; Paradev stops the dev server itself.)
set -uo pipefail
node .paradev/port.mjs release && echo "Released dev-server port reservation"
exit 0
