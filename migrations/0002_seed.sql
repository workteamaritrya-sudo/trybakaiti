-- Seed Indian cities events & demo organizer for instant local preview

INSERT OR IGNORE INTO organizers (id, name, email, phone, upi_id, created_at) VALUES
  ('org_bakaiti_demo', 'Bakaiti Collective', 'host@trybakaiti.in', '9876543210', 'trybakaiti@okicici', '2026-11-25T10:00:00Z'),
  ('org_bombay_underground', 'Bombay Sound Labs', 'sounds@trybakaiti.in', '9820112233', 'bombaysound@okaxis', '2026-11-25T11:00:00Z');

INSERT OR IGNORE INTO events (id, organizer_id, slug, title, city, venue, event_date, poster_url, status, scanner_pin, created_at) VALUES
  ('evt_mumbai_01', 'org_bombay_underground', 'midnight-baithak-mumbai', 'Midnight Baithak: Boiler Room Edition', 'Mumbai', 'antiSOCIAL, Lower Parel', '2026-12-12T21:30', '/media/preset/mumbai-techno.svg', 'LIVE', '4829', '2026-11-26T09:00:00Z'),
  ('evt_blr_01', 'org_bakaiti_demo', 'indiranagar-comedy-chaos', 'Indiranagar Late Night Standup & Crowdwork', 'Bengaluru', 'The Underground Comedy Club, 100ft Rd', '2026-12-06T20:00', '/media/preset/blr-comedy.svg', 'LIVE', '7391', '2026-11-26T10:00:00Z'),
  ('evt_del_01', 'org_bakaiti_demo', 'hauz-khas-rooftop-vinyl', 'Hauz Khas Sunset Vinyl & Chai Sessions', 'Delhi', 'Summer House Rooftop, Hauz Khas', '2026-12-14T17:30', '/media/preset/delhi-vinyl.svg', 'LIVE', '5514', '2026-11-26T11:00:00Z'),
  ('evt_pune_01', 'org_bakaiti_demo', 'koregaon-park-indie-jam', 'KP Unplugged: Indie Acoustic & Poetry', 'Pune', 'High Spirits Cafe, Koregaon Park', '2026-12-19T19:30', '/media/preset/pune-indie.svg', 'LIVE', '8102', '2026-11-26T12:00:00Z'),
  ('evt_goa_01', 'org_bombay_underground', 'anjuna-cliffside-sunrise', 'Anjuna Cliffside: Dawn Melodic House', 'Goa', 'Chronicle Cliff, Vagator-Anjuna', '2026-12-27T04:30', '/media/preset/goa-sunrise.svg', 'LIVE', '9045', '2026-11-26T13:00:00Z');

INSERT OR IGNORE INTO ticket_tiers (id, event_id, name, price, total_qty, sold_qty) VALUES
  ('tier_mum_eb', 'evt_mumbai_01', 'Early Bird Entry', 799, 80, 74),
  ('tier_mum_ga', 'evt_mumbai_01', 'Phase 1 General Access', 1299, 150, 92),
  ('tier_mum_vip', 'evt_mumbai_01', 'Backstage Booth Pass', 2999, 25, 19),

  ('tier_blr_eb', 'evt_blr_01', 'Student / Early Entry', 399, 40, 38),
  ('tier_blr_ga', 'evt_blr_01', 'Front Row Chaos', 699, 90, 51),

  ('tier_del_ga', 'evt_del_01', 'Sunset Rooftop Pass', 599, 120, 64),
  ('tier_del_couple', 'evt_del_01', 'Couple Entry (Admits 2)', 999, 40, 22),

  ('tier_pun_ga', 'evt_pune_01', 'General Admission', 499, 100, 45),
  ('tier_pun_cover', 'evt_pune_01', 'Entry + ₹300 F&B Cover', 799, 60, 31),

  ('tier_goa_eb', 'evt_goa_01', 'Dawn Entry Pass', 1499, 150, 118),
  ('tier_goa_vip', 'evt_goa_01', 'Cliff Deck VIP', 3499, 40, 27);
