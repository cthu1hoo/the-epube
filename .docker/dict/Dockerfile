ARG PROXY_REGISTRY
FROM ${PROXY_REGISTRY}debian:bookworm-slim

ARG DEBIAN_MIRROR

COPY .docker/dict/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt

RUN [ ! -z ${DEBIAN_MIRROR} ] && \
      sed -i.bak "s#http://deb.debian.org/debian#${DEBIAN_MIRROR}#" /etc/apt/sources.list.d/debian.sources ; \
   apt-get update && \
   apt-get install -y dictd mueller7-dict procps net-tools && \
   apt-get clean

COPY .docker/dict/dictd.conf /etc/dictd/dictd.conf

EXPOSE 2628

ENTRYPOINT /usr/sbin/dictd -d nodetach
