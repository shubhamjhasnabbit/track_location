-- Every hour, delete location history older than 7 days.
create extension if not exists pg_cron;
select cron.schedule('delete-old-locations', '7 * * * *', 'select private.delete_old_locations()');
