# Registry proxy prefix, e.g. nexus.example.com/docker.io/ (empty = Docker Hub)
ARG PROXY_REGISTRY=
FROM ${PROXY_REGISTRY}alpine:3.25
EXPOSE 9000/tcp

ENV SCRIPT_ROOT=/opt/epube
ENV DST_DIR=/var/www/html/books

# Used to centralize the PHP version suffix for packages and paths
ENV PHP_SUFFIX=84

ENV OWNER_UID=1000
ENV OWNER_GID=1000

# Base URL of the Alpine package mirror, e.g. nexus.example.com/repository/alpine
# (empty = keep the default alpinelinux.org repositories)
ARG ALPINE_MIRROR=

RUN mkdir -p /var/www/html && \
	if [ ! -z "$ALPINE_MIRROR" ]; then \
	sed -i -E "s#https?://[^/]*alpinelinux\.org(/alpine)?#$ALPINE_MIRROR#" /etc/apk/repositories; \
fi && \
	addgroup -g $OWNER_GID app && \
	adduser -D -h /var/www/html -G app -u $OWNER_UID app && \
	apk add --no-cache postgresql-client git sqlite php${PHP_SUFFIX} \
	$(for p in fpm pdo gd mbstring pecl-apcu \
		pgsql pdo_pgsql \
		intl xml session opcache \
		dom fileinfo json \
		sqlite3 pdo_sqlite \
		zip curl openssl \
		pecl-xdebug; do \
			php_pkgs="$php_pkgs php${PHP_SUFFIX}-$p"; \
		done; \
	echo $php_pkgs) && \
	sed -i -e 's/post_max_size = 8M/post_max_size = 64M/' /etc/php${PHP_SUFFIX}/php.ini && \
	sed -i -e 's/^listen = 127.0.0.1:9000/listen = 9000/' \
		-e 's/;\(clear_env\) = .*/\1 = no/i' \
		-e 's/^\(user\|group\) = .*/\1 = app/i' \
		-e 's/;\(php_admin_value\[error_log\]\) = .*/\1 = \/tmp\/error.log/' \
		-e 's/;\(php_admin_flag\[log_errors\]\) = .*/\1 = on/' \
			/etc/php${PHP_SUFFIX}/php-fpm.d/www.conf

COPY . ${DST_DIR}
COPY .docker/app/index.php /var/www/html

RUN \
	mkdir -p /var/www/html ${SCRIPT_ROOT} ${DST_DIR}/sessions && \
	chown -R app:app /etc/php${PHP_SUFFIX} /root /var/log/php${PHP_SUFFIX} && \
	chown -R root:root /var/www/html && \
	chmod -R u=rwX,go=rX /var/www/html && \
	chown -R app:app ${DST_DIR}/sessions && \
	git config --system --add safe.directory '*'

ARG CI_COMMIT_BRANCH
ENV CI_COMMIT_BRANCH=${CI_COMMIT_BRANCH}

ARG CI_COMMIT_SHORT_SHA
ENV CI_COMMIT_SHORT_SHA=${CI_COMMIT_SHORT_SHA}

ARG CI_COMMIT_TIMESTAMP
ENV CI_COMMIT_TIMESTAMP=${CI_COMMIT_TIMESTAMP}

ARG CI_COMMIT_SHA
ENV CI_COMMIT_SHA=${CI_COMMIT_SHA}

ADD .docker/app/startup.sh ${SCRIPT_ROOT}
ADD .docker/app/index.php ${SCRIPT_ROOT}

RUN chmod 0755 ${SCRIPT_ROOT}/startup.sh

ENV PHP_WORKER_MAX_CHILDREN=5
ENV PHP_WORKER_MEMORY_LIMIT=256M

# Admin bootstrap account. Only the *name* is baked in — never a password.
# If the user does not exist at first boot, startup.sh creates it with a
# randomly generated password, printed once to the container log.
# Override the name with -e EPUBE_ADMIN_USER=..., or supply your own password
# via -e EPUBE_ADMIN_PASS=... if you must.
ENV EPUBE_ADMIN_USER="admin"

# EPUBE_XDEBUG_HOST defaults to host IP if unset
ENV EPUBE_XDEBUG_ENABLED=""
ENV EPUBE_XDEBUG_HOST=""
ENV EPUBE_XDEBUG_PORT="9000"

ENV EPUBE_DB_TYPE="sqlite"
ENV EPUBE_DB_HOST="db"
ENV EPUBE_DB_PORT="5432"

ENV EPUBE_SCRATCH_DB="db/scratch.db"
ENV EPUBE_BOOKS_DIR="/books"
ENV EPUBE_CALIBRE_DB="/books/metadata.db"
ENV EPUBE_DICT_SERVER="dict"

USER app

CMD ${SCRIPT_ROOT}/startup.sh
