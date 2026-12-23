# Registry proxy prefix, e.g. nexus.example.com/docker.io/ (empty = Docker Hub)
ARG PROXY_REGISTRY=
FROM ${PROXY_REGISTRY}debian:bookworm-slim

# Base URL of the Debian package mirror, e.g. nexus.example.com/repository/debian
# (empty = keep the default deb.debian.org repository)
ARG DEBIAN_MIRROR=

COPY .docker/dict/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt

RUN if [ ! -z "$DEBIAN_MIRROR" ]; then \
	sed -i "s#http://deb.debian.org/debian#$DEBIAN_MIRROR#" /etc/apt/sources.list.d/debian.sources; \
fi && \
   apt-get update && \
   apt-get install -y dictd mueller7-dict procps net-tools && \
   apt-get clean

COPY .docker/dict/dictd.conf /etc/dictd/dictd.conf

EXPOSE 2628

ENTRYPOINT /usr/sbin/dictd -d nodetach
