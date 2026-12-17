# syntax=docker/dockerfile:1
#
# Laravel API image (PHP-FPM). Build from the repository root:
#   docker build -f docker/php/Dockerfile -t meridian-app .
# The same image runs the web workers (php-fpm, the default) and the queue worker.

# ---- Base: PHP 8.4 FPM with the extensions the app needs ---------------------------
FROM php:8.4-fpm-alpine AS base

COPY --from=mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/
# pdo_pgsql: PostgreSQL · bcmath: money arithmetic · intl: report currency formatting
# gd + zip: PDF and Excel exports · pcntl: graceful queue-worker shutdown · opcache
RUN install-php-extensions pdo_pgsql bcmath intl gd zip pcntl opcache \
    && apk add --no-cache su-exec fcgi \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY docker/php/php.ini "$PHP_INI_DIR/conf.d/zz-meridian.ini"
COPY docker/php/www.conf /usr/local/etc/php-fpm.d/zz-meridian.conf

WORKDIR /var/www/html

# ---- Dependencies: Composer packages without dev tools -----------------------------
FROM base AS vendor

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader

COPY backend/ ./
RUN composer dump-autoload --no-dev --optimize --no-interaction

# ---- Runtime ------------------------------------------------------------------------
FROM base AS runtime

ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr

COPY --from=vendor /var/www/html /var/www/html

# Only storage/ and bootstrap/cache are writable by the PHP workers; the code is not.
RUN mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions \
        storage/framework/views storage/logs bootstrap/cache /var/lib/meridian \
    && chown -R www-data:www-data storage bootstrap/cache

COPY docker/php/entrypoint.sh /usr/local/bin/meridian-entrypoint
RUN chmod +x /usr/local/bin/meridian-entrypoint

ENTRYPOINT ["meridian-entrypoint"]
CMD ["php-fpm"]
