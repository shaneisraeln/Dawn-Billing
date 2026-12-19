-- SAMPLE DATA for local development only (runs on `supabase db reset`).
-- Replace with the studio's real details from Settings (PRD Q2–Q4).
-- Money is paise: ₹150 = 15000.

update public.studio_settings set
  name = 'Dawn Studio (sample)',
  address = '12, Sample Street, Coimbatore, Tamil Nadu 641001',
  phone = '9000000000',
  upi_id = 'dawnstudio@upi',
  default_language = 'en',
  quotation_valid_days = 15,
  quotation_terms_en = E'50% advance to confirm the booking.\nBalance before album delivery.\nAlbum delivery within 45 days of the event.\nAdvance is not refundable on cancellation.',
  quotation_terms_ta = E'முன்பதிவை உறுதிசெய்ய 50% முன்பணம்.\nஆல்பம் வழங்கும் முன் மீதித் தொகை.\nநிகழ்ச்சிக்குப் பின் 45 நாட்களுக்குள் ஆல்பம் வழங்கப்படும்.\nரத்து செய்தால் முன்பணம் திருப்பித் தரப்படாது.',
  footer_note_en = 'Thank you for choosing us!',
  footer_note_ta = 'எங்களைத் தேர்ந்தெடுத்தமைக்கு நன்றி!';

insert into public.item_categories (id, name_en, name_ta, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Passport & ID photos', 'பாஸ்போர்ட் & அடையாள புகைப்படங்கள்', 1),
  ('10000000-0000-0000-0000-000000000002', 'Photo frames', 'புகைப்பட சட்டங்கள்', 2),
  ('10000000-0000-0000-0000-000000000003', 'Prints', 'பிரிண்ட்கள்', 3),
  ('10000000-0000-0000-0000-000000000004', 'Wedding add-ons', 'திருமண கூடுதல்கள்', 4);

insert into public.items (category_id, name_en, name_ta, price, kind, quick_tap, unit, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Passport photo (8 copies)', 'பாஸ்போர்ட் புகைப்படம் (8 பிரதிகள்)', 15000, 'counter', true, 'set', 1),
  ('10000000-0000-0000-0000-000000000001', 'Passport photo (16 copies)', 'பாஸ்போர்ட் புகைப்படம் (16 பிரதிகள்)', 25000, 'counter', true, 'set', 2),
  ('10000000-0000-0000-0000-000000000001', 'Stamp size photo (12 copies)', 'ஸ்டாம்ப் அளவு புகைப்படம் (12 பிரதிகள்)', 12000, 'counter', true, 'set', 3),
  ('10000000-0000-0000-0000-000000000001', 'Visa photo (soft copy + 4 prints)', 'விசா புகைப்படம் (சாஃப்ட் காப்பி + 4)', 20000, 'counter', false, 'set', 4),
  ('10000000-0000-0000-0000-000000000002', 'Photo frame 4×6', 'புகைப்பட சட்டம் 4×6', 25000, 'counter', true, 'pcs', 1),
  ('10000000-0000-0000-0000-000000000002', 'Photo frame 8×10', 'புகைப்பட சட்டம் 8×10', 60000, 'counter', true, 'pcs', 2),
  ('10000000-0000-0000-0000-000000000002', 'Photo frame 12×18', 'புகைப்பட சட்டம் 12×18', 150000, 'counter', true, 'pcs', 3),
  ('10000000-0000-0000-0000-000000000002', 'Photo frame 16×24', 'புகைப்பட சட்டம் 16×24', 250000, 'counter', false, 'pcs', 4),
  ('10000000-0000-0000-0000-000000000003', 'Print 4×6', 'பிரிண்ட் 4×6', 2000, 'counter', true, 'pcs', 1),
  ('10000000-0000-0000-0000-000000000003', 'Print A4', 'பிரிண்ட் A4', 8000, 'counter', false, 'pcs', 2),
  ('10000000-0000-0000-0000-000000000004', 'Extra album (30 sheets)', 'கூடுதல் ஆல்பம் (30 தாள்கள்)', 1500000, 'wedding', false, 'pcs', 1),
  ('10000000-0000-0000-0000-000000000004', 'Drone coverage (per event)', 'ட்ரோன் படப்பிடிப்பு (ஒரு நிகழ்ச்சிக்கு)', 1000000, 'wedding', false, 'event', 2),
  ('10000000-0000-0000-0000-000000000004', 'LED wall (per event)', 'LED திரை (ஒரு நிகழ்ச்சிக்கு)', 1200000, 'wedding', false, 'event', 3),
  ('10000000-0000-0000-0000-000000000004', 'Extra photographer (per event)', 'கூடுதல் புகைப்படக் கலைஞர் (ஒரு நிகழ்ச்சிக்கு)', 800000, 'wedding', false, 'event', 4);

insert into public.packages (id, name_en, name_ta, description_en, description_ta, price, sort_order) values
  ('20000000-0000-0000-0000-000000000001', 'Silver wedding package', 'சில்வர் திருமண பேக்கேஜ்',
   'Candid + traditional photography for wedding day', 'திருமண நாளுக்கான கேண்டிட் + பாரம்பரிய புகைப்படம்', 6000000, 1),
  ('20000000-0000-0000-0000-000000000002', 'Gold wedding package', 'கோல்ட் திருமண பேக்கேஜ்',
   'Photo + video for engagement and wedding', 'நிச்சயதார்த்தம் மற்றும் திருமணத்திற்கு புகைப்படம் + வீடியோ', 11000000, 2),
  ('20000000-0000-0000-0000-000000000003', 'Platinum wedding package', 'பிளாட்டினம் திருமண பேக்கேஜ்',
   'Full coverage: engagement, wedding, reception, drone and highlights film', 'முழு கவரேஜ்: நிச்சயதார்த்தம், திருமணம், வரவேற்பு, ட்ரோன் மற்றும் ஹைலைட்ஸ் படம்', 18000000, 3);

insert into public.package_lines (package_id, description_en, description_ta, qty, rate, sort_order) values
  ('20000000-0000-0000-0000-000000000001', 'Traditional photography', 'பாரம்பரிய புகைப்படம்', 1, 2500000, 1),
  ('20000000-0000-0000-0000-000000000001', 'Candid photography', 'கேண்டிட் புகைப்படம்', 1, 2000000, 2),
  ('20000000-0000-0000-0000-000000000001', 'Album (30 sheets)', 'ஆல்பம் (30 தாள்கள்)', 1, 1500000, 3),

  ('20000000-0000-0000-0000-000000000002', 'Traditional photography (2 events)', 'பாரம்பரிய புகைப்படம் (2 நிகழ்ச்சிகள்)', 1, 4000000, 1),
  ('20000000-0000-0000-0000-000000000002', 'Candid photography (2 events)', 'கேண்டிட் புகைப்படம் (2 நிகழ்ச்சிகள்)', 1, 3000000, 2),
  ('20000000-0000-0000-0000-000000000002', 'Traditional video', 'பாரம்பரிய வீடியோ', 1, 2500000, 3),
  ('20000000-0000-0000-0000-000000000002', 'Album (40 sheets)', 'ஆல்பம் (40 தாள்கள்)', 1, 1500000, 4),

  ('20000000-0000-0000-0000-000000000003', 'Traditional photography (3 events)', 'பாரம்பரிய புகைப்படம் (3 நிகழ்ச்சிகள்)', 1, 5000000, 1),
  ('20000000-0000-0000-0000-000000000003', 'Candid photography (3 events)', 'கேண்டிட் புகைப்படம் (3 நிகழ்ச்சிகள்)', 1, 4500000, 2),
  ('20000000-0000-0000-0000-000000000003', 'Traditional + candid video', 'பாரம்பரிய + கேண்டிட் வீடியோ', 1, 4000000, 3),
  ('20000000-0000-0000-0000-000000000003', 'Drone coverage', 'ட்ரோன் படப்பிடிப்பு', 1, 1000000, 4),
  ('20000000-0000-0000-0000-000000000003', 'Highlights film', 'ஹைலைட்ஸ் படம்', 1, 1500000, 5),
  ('20000000-0000-0000-0000-000000000003', '2 albums (40 sheets each)', '2 ஆல்பங்கள் (ஒவ்வொன்றும் 40 தாள்கள்)', 1, 2000000, 6);

insert into public.discount_presets (name_en, name_ta, kind, value, applies_to, sort_order) values
  ('Regular customer 5%', 'வழக்கமான வாடிக்கையாளர் 5%', 'percent', 500, 'any', 1),
  ('Wedding early booking ₹5,000 off', 'முன்கூட்டிய திருமண முன்பதிவு ₹5,000 தள்ளுபடி', 'amount', 500000, 'wedding', 2);
