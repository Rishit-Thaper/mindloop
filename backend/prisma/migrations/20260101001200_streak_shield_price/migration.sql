-- Make Streak Shield genuinely expensive so protecting a streak takes real effort.
update public.shop_catalog set price = 450 where id = 'shield';
