FROM registry.fakecake.org/docker.io/debian:bookworm-slim

RUN apt-get update && apt-get install -y dictd mueller7-dict procps net-tools

COPY .docker/dict/dictd.conf /etc/dictd/dictd.conf

EXPOSE 2628

ENTRYPOINT /usr/sbin/dictd -d nodetach
