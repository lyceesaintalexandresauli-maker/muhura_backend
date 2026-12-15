const express = require('express');
const router = express.Router();
const pool = require('../db');
const { authenticateToken, authorizeRoles } = require('./auth');
const { getSupabaseClientOrRespond, respondSupabaseError } = require('./supabaseData');
const adminOnly = [authenticateToken, authorizeRoles('admin')];
const MAX_PAGE_SIZE = 50;

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
};

const cleanText = (value, maxLen = 1000) => {
  if (value === undefined || value === null) return '';
  return String(value).trim().replace(/\s+/g, ' ').slice(0, maxLen);
};

const parseOffset = (value) => {
  if (value === undefined) return 0;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null;
  return parsed;
};

router.get('/', async (req, res) => {
  try {
    const limitRaw = parsePositiveInt(req.query.limit);
    const limit = Math.min(limitRaw || 20, MAX_PAGE_SIZE);
    const offset = parseOffset(req.query.offset);
    if (offset === null) {
      return res.status(400).json({ error: 'Invalid event offset' });
    }

    const search = cleanText(req.query.search, 80)
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const category = cleanText(req.query.category, 50);
    const supabase = getSupabaseClientOrRespond(res, 'Events');
    if (!supabase) return;

    let query = supabase
      .from('events')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (search) {
      const pattern = `"%${search}%"`;
      query = query.or(`title.ilike.${pattern},description.ilike.${pattern}`);
    }
    if (category) {
      query = query.ilike('category', category);
    }

    const { data, error } = await query;
    if (error) return respondSupabaseError(res, 'Events', 'load', error);
    return res.json(data);
  } catch (err) {
    return respondSupabaseError(res, 'Events', 'load', err);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid event id' });
    }
    const supabase = getSupabaseClientOrRespond(res, 'Events');
    if (!supabase) return;

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) return respondSupabaseError(res, 'Events', 'load', error);
    if (!data) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.json(data);
  } catch (err) {
    return respondSupabaseError(res, 'Events', 'load', err);
  }
});

router.post('/', ...adminOnly, async (req, res) => {
  try {
    const title = cleanText(req.body.title, 160);
    const description = cleanText(req.body.description, 5000);
    const category = cleanText(req.body.category, 80);
    const imagePath = cleanText(req.body.image_path, 2048);
    const videoUrl = cleanText(req.body.video_url, 2048) || null;
    if (!title || !description) {
      return res.status(400).json({ error: 'title and description are required' });
    }
    const result = await pool.query(
      'INSERT INTO events (title, description, category, image_path, video_url) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [title, description, category || null, imagePath || null, videoUrl]
    );
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
});

router.put('/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid event id' });
    }
    const title = cleanText(req.body.title, 160);
    const description = cleanText(req.body.description, 5000);
    const category = cleanText(req.body.category, 80);
    const imagePath = cleanText(req.body.image_path, 2048);
    const videoUrl = req.body.video_url === undefined
      ? null
      : cleanText(req.body.video_url, 2048) || null;
    if (!title || !description) {
      return res.status(400).json({ error: 'title and description are required' });
    }
    const result = await pool.query(
      'UPDATE events SET title = $1, description = $2, category = $3, image_path = $4, video_url = COALESCE($5, video_url) WHERE id = $6 RETURNING *',
      [title, description, category || null, imagePath || null, videoUrl, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid event id' });
    }
    const result = await pool.query('DELETE FROM events WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.json({ message: 'Event deleted' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
