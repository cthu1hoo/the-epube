#!/bin/sh -e

if [ "$EPUBE_DB_TYPE" == "pgsql" ]; then
	while ! pg_isready -h $EPUBE_DB_HOST -U $EPUBE_DB_USER; do
		echo waiting until $EPUBE_DB_HOST is ready...
		sleep 3
	done
fi

export PGPASSWORD=$DB_PASS

if [ ! -z "${EPUBE_XDEBUG_ENABLED}" ]; then
	if [ -z "${EPUBE_XDEBUG_HOST}" ]; then
		export EPUBE_XDEBUG_HOST=$(ip ro sh 0/0 | cut -d " " -f 3)
	fi
	echo enabling xdebug with the following parameters:
	env | grep EPUBE_XDEBUG
	cat > /etc/php${PHP_SUFFIX}/conf.d/50_xdebug.ini <<EOF
zend_extension=xdebug.so
xdebug.mode=debug
xdebug.start_with_request = yes
xdebug.client_port = ${EPUBE_XDEBUG_PORT}
xdebug.client_host = ${EPUBE_XDEBUG_HOST}
EOF
fi

sed -i.bak "s/^\(memory_limit\) = \(.*\)/\1 = ${PHP_WORKER_MEMORY_LIMIT}/" \
	/etc/php${PHP_SUFFIX}/php.ini

sed -i.bak "s/^\(pm.max_children\) = \(.*\)/\1 = ${PHP_WORKER_MAX_CHILDREN}/" \
	/etc/php${PHP_SUFFIX}/php-fpm.d/www.conf

php${PHP_SUFFIX} $DST_DIR/update.php --update-schema=force-yes

rm -f /tmp/error.log && mkfifo /tmp/error.log

(tail -q -f /tmp/error.log >> /proc/1/fd/2) &

# --- Bootstrap admin account -------------------------------------------------
# If the configured admin user does not exist yet, create it. When no password
# is supplied via EPUBE_ADMIN_PASS, generate a random one and print it to the
# container log exactly once. No static credentials ship in the image.
generate_password() {
	local pass=""
	while [ ${#pass} -lt 24 ]; do
		pass="${pass}$(head -c 128 /dev/urandom | tr -dc 'A-Za-z0-9')"
	done
	printf '%s' "${pass:0:24}"
}

php${PHP_SUFFIX} "$DST_DIR/update.php" --user-list > /tmp/epube_users.txt

if ! grep -q "^.*\. *${EPUBE_ADMIN_USER}\$" /tmp/epube_users.txt; then
	if [ -n "$EPUBE_ADMIN_PASS" ]; then
		printf 'Creating admin user "%s" with password from environment.\n' "$EPUBE_ADMIN_USER"
	else
		EPUBE_ADMIN_PASS="$(generate_password)"
		printf 'Creating admin user "%s" with generated password: %s\n' "$EPUBE_ADMIN_USER" "$EPUBE_ADMIN_PASS"
		printf 'Store it now — it will not be shown again.\n'
	fi
	php${PHP_SUFFIX} "$DST_DIR/update.php" --user-add="${EPUBE_ADMIN_USER}:${EPUBE_ADMIN_PASS}"
fi

rm -f /tmp/epube_users.txt

exec /usr/sbin/php-fpm${PHP_SUFFIX} --nodaemonize --force-stderr -R
