FROM php:8.3-apache
RUN a2enmod rewrite headers \
 && sed -ri 's!AllowOverride None!AllowOverride All!' /etc/apache2/apache2.conf \
 && printf '<Directory /var/www/html>\n  AllowOverride All\n</Directory>\n' > /etc/apache2/conf-available/override.conf \
 && a2enconf override
COPY . /var/www/html/
ENV DATA_DIR=/data
RUN mkdir -p /data && chown -R www-data:www-data /data /var/www/html
CMD ["sh", "-c", "sed -ri \"s/Listen 80/Listen ${PORT:-8080}/\" /etc/apache2/ports.conf && sed -ri \"s/<VirtualHost \\*:80>/<VirtualHost *:${PORT:-8080}>/\" /etc/apache2/sites-available/000-default.conf && mkdir -p /data && chown -R www-data:www-data /data && exec apache2-foreground"]
