#!/bin/sh
# RESOLVER is optional. When it is blank, derive the resolver from the
# container's /etc/resolv.conf (the runtime's own DNS) rather than hardcoding
# an address that may be unreachable: .env carries the k8s cluster DNS for
# prod, and docker's embedded 127.0.0.11 does not exist under rootless podman.
#
# The directive cannot simply be dropped: fastcgi_pass uses a variable
# ($backend), and nginx only resolves variable upstreams through `resolver`.
# Without it every PHP request fails with "no resolver defined to resolve app".
# Runs after 20-envsubst-on-templates.sh has generated /etc/nginx/nginx.conf.
if [ -z "${RESOLVER:-}" ]; then
	conf=/etc/nginx/nginx.conf
	# first nameserver that is actually reachable from inside the container.
	# 127.0.0.53 is systemd-resolved's stub listener and is *not* routable from
	# the container's netns, but docker/podman embedded DNS (127.0.0.11) is, so
	# only the stub is skipped — not all of 127/8.
	nameserver=$(awk '$1 == "nameserver" && $2 != "127.0.0.53" && $2 !~ /^(::1|169\.254\.|fe80)/ { print $2; exit }' /etc/resolv.conf 2>/dev/null)

	if [ -n "$nameserver" ]; then
		sed -i "s|^\([[:space:]]*\)resolver[[:space:]].*|\1resolver $nameserver valid=5s;|" "$conf"
	else
		# no usable system DNS either; leave the directive out
		sed -i '/^[[:space:]]*resolver[[:space:]]/d' "$conf"
	fi
fi