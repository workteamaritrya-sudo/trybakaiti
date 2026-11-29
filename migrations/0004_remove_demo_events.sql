-- The original seed events were local-preview examples, not real listings.
DELETE FROM events
WHERE id IN ('evt_mumbai_01', 'evt_blr_01', 'evt_del_01', 'evt_pune_01', 'evt_goa_01');

DELETE FROM organizers
WHERE id IN ('org_bakaiti_demo', 'org_bombay_underground')
  AND NOT EXISTS (SELECT 1 FROM events WHERE events.organizer_id = organizers.id);
