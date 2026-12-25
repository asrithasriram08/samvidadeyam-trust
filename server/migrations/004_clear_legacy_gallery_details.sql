UPDATE gallery
SET
  title = CASE
    WHEN title IN (
      'Photo archive 1',
      'Photo archive 2',
      'Vedic Practice Session 1',
      'Vedic Practice Session 2',
      'Vedic Practice Session 3',
      'Vedic Practice Session 4',
      'Vedic Practice Session 5',
      'Vedic Practice Session 6',
      'Vedic Practice Session 7',
      'Vedic Practice Session 8',
      'Vedic Practice Session 9',
      'Vedic Practice Session 10',
      'Vedic Practice Session 11',
      'Vedic Practice Session 12',
      'Vedic Practice Session 13',
      'Vedic Practice Session 14',
      'Vedic Practice Session 15',
      'Vedic Practice Session 16',
      'Vedic Practice Session 17',
      'Vedic Practice Session 18',
      'Vedic Practice Session 19',
      'Vedic Practice Session 20',
      'Vedic Practice Session 21',
      'Vedic Practice Session 22',
      'Vedic Practice Session 23',
      'Vedic Practice Session 24',
      'Vedic Practice Session 25',
      'Vedic Practice Session 26',
      'Vedic Practice Session 27',
      'Vedic Practice Session 28',
      'Vedic Practice Session 29',
      'Field report 1',
      'Field report 2',
      'Field report 3',
      'Vedic chant event 1',
      'Vedic chant event 2',
      'Vedic chant event 3',
      'Vedic chant event 4'
    ) THEN ''
    ELSE title
  END,
  caption = CASE
    WHEN caption IN (
      'Images from community events and learning spaces.',
      'Snapshots of Vedic learning, chanting, and student mentorship.',
      'Highlights from ongoing support to Pāṭaśhālas and seva work.',
      'Gatherings that bring Vedic chanting into community life.'
    ) THEN ''
    ELSE caption
  END
WHERE image LIKE '/assets/gallery/%'
  AND event_date IS NULL;
