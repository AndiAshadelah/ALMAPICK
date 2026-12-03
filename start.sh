#!/bin/sh
P="${PORT:-8080}"
rm -f /etc/apache2/mods-enabled/mpm_*.load /etc/apache2/mods-enabled/mpm_*.conf
ln -s ../mods-available/mpm_prefork.load /etc/apache2/mods-enabled/mpm_prefork.load
ln -s ../mods-available/mpm_prefork.conf /etc/apache2/mods-enabled/mpm_prefork.conf
sed -ri "s/^Listen .*/Listen $P/" /etc/apache2/ports.conf
sed -ri "s/<VirtualHost \*:[0-9]+>/<VirtualHost *:$P>/" /etc/apache2/sites-available/000-default.conf
echo "ServerName localhost" > /etc/apache2/conf-enabled/servername.conf
mkdir -p /data && chown -R www-data:www-data /data
echo "mpm enabled: $(ls /etc/apache2/mods-enabled | grep mpm | tr '\n' ' ') port $P"
exec apache2-foreground
