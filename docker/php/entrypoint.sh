#!/bin/sh
# Start-up for the Laravel image.
#
#   php-fpm (default)  prepare the app, run migrations, seed an empty database once, then serve
#   anything else      run it as www-data, e.g. `php artisan queue:work` or `php artisan tinker`
#
# Environment:
#   APP_KEY         if empty, a key is generated on first boot and kept in /var/lib/meridian
#                   (mount a volume there). Production sets APP_KEY explicitly.
#   SEED_DEMO_DATA  "true" loads the demonstration dataset into an empty database;
#                   otherwise only roles, permissions and the ADMIN_EMAIL account are created.
set -eu
cd /var/www/html

as_app() { su-exec www-data "$@"; }

if [ -z "${APP_KEY:-}" ]; then
    keyfile=/var/lib/meridian/app.key
    if [ ! -s "$keyfile" ]; then
        echo "meridian: no APP_KEY set, generating one in $keyfile"
        umask 077
        as_app php artisan key:generate --show --no-ansi > "$keyfile.tmp"
        mv "$keyfile.tmp" "$keyfile"
    fi
    APP_KEY=$(cat "$keyfile")
    export APP_KEY
fi

if [ "$1" = "php-fpm" ]; then
    # Caches are built here, not in the image, because they capture the runtime environment.
    as_app php artisan optimize --no-ansi

    attempt=1
    until as_app php artisan migrate --force --no-ansi; do
        if [ "$attempt" -ge 10 ]; then
            echo "meridian: migrations failed after $attempt attempts" >&2
            exit 1
        fi
        echo "meridian: database not ready, retrying in 3s ($attempt)"
        attempt=$((attempt + 1))
        sleep 3
    done

    if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
        as_app php artisan meridian:install --demo --no-ansi
    else
        as_app php artisan meridian:install --no-ansi
    fi

    exec "$@"
fi

exec su-exec www-data "$@"
