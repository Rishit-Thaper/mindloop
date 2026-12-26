-- Rebalance Mind Shop pricing so banners, custom banner builder, and mascot pets feel rewarding to earn.

update public.shop_catalog set price = case id
  when 'hint' then 60
  when 'shield' then 150
  when 'banner_grid' then 200
  when 'banner_waves' then 260
  when 'banner_stars' then 320
  when 'banner_prism' then 400
  when 'banner_custom' then 750
  when 'pet_sprout' then 280
  when 'pet_nova' then 380
  when 'pet_voxel' then 480
  when 'pet_astra' then 600
  when 'pet_zen' then 850
  else price
end;
