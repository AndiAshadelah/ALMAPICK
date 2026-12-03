FROM php:8.3-apache
RUN a2enmod rewrite headers \
 && sed -ri 's!AllowOverride None!AllowOverride All!' /etc/apache2/apache2.conf \
 && printf '<Directory /var/www/html>\n  AllowOverride All\n</Directory>\n' > /etc/apache2/conf-available/override.conf \
 && a2enconf override
COPY . /var/www/html/
COPY start.sh /usr/local/bin/start.sh
RUN chmod +x /usr/local/bin/start.sh && chown -R www-data:www-data /var/www/html
ENV DATA_DIR=/data
CMD ["/usr/local/bin/start.sh"]
