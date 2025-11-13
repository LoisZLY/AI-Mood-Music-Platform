import { Hono } from 'npm:hono';
import { cors } from 'npm:hono/cors';
import { logger } from 'npm:hono/logger';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';

const app = new Hono();

app.use('*', cors());
app.use('*', logger(console.log));

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

// Initialize storage buckets
async function initStorage() {
  const musicBucketName = 'make-b76ad99d-music';
  const coverBucketName = 'make-b76ad99d-covers';
  
  const { data: buckets } = await supabase.storage.listBuckets();
  
  const musicBucketExists = buckets?.some(bucket => bucket.name === musicBucketName);
  if (!musicBucketExists) {
    await supabase.storage.createBucket(musicBucketName, { public: false });
  }
  
  const coverBucketExists = buckets?.some(bucket => bucket.name === coverBucketName);
  if (!coverBucketExists) {
    await supabase.storage.createBucket(coverBucketName, { public: false });
  }
}

initStorage().catch(console.error);

// Optional: generate audio with Suno (if SUNO_API_KEY and SUNO_API_ENDPOINT are set)
async function generateSongWithSuno(musicParams: any, userId: string) {
  try {
    const provider = Deno.env.get('GENERATOR_PROVIDER') || 'suno';

    // If configured to use Hugging Face, prefer that path when keys exist
    if (provider === 'huggingface') {
      const hfKey = Deno.env.get('HUGGINGFACE_API_KEY');
      const hfModel = Deno.env.get('HUGGINGFACE_MODEL') || 'facebook/musicgen-small';
      if (hfKey) {
        const prompt = `Create a ${musicParams.mood_tag} song at ${musicParams.tempo} BPM in the key of ${musicParams.key}.`;
        const hfEndpoint = `https://api-inference.huggingface.co/models/${hfModel}`;

        const res = await fetch(hfEndpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${hfKey}`,
            'Accept': 'audio/wav',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            inputs: prompt,
            options: { wait_for_model: true }
          })
        });

        if (!res.ok) {
          console.log('HuggingFace returned non-OK', res.status, await res.text());
          return null;
        }

        // HF may return audio/wav as binary or JSON with base64, handle both
        const ct = res.headers.get('content-type') || '';
        let fileBuffer: Uint8Array | null = null;
        if (ct.includes('application/json')) {
          const json = await res.json();
          if (json.error) {
            console.log('HF error:', json.error);
            return null;
          }
          if (json.audio_base64) {
            const bin = globalThis.atob(json.audio_base64);
            const arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            fileBuffer = arr;
          } else if (json.audio_url) {
            const r2 = await fetch(json.audio_url);
            const ab = await r2.arrayBuffer();
            fileBuffer = new Uint8Array(ab);
          } else {
            console.log('HF JSON missing audio payload');
            return null;
          }
        } else {
          const ab = await res.arrayBuffer();
          fileBuffer = new Uint8Array(ab);
        }

        if (!fileBuffer) return null;

        const filename = `${userId}/${crypto.randomUUID()}.wav`;
        const { error: uploadError } = await supabase.storage
          .from('make-b76ad99d-music')
          .upload(filename, fileBuffer, { contentType: 'audio/wav', upsert: false });

        if (uploadError) {
          console.log('Error uploading HF audio to storage:', uploadError);
          return null;
        }

        const { data: signedData, error: signedErr } = await supabase.storage
          .from('make-b76ad99d-music')
          .createSignedUrl(filename, 60 * 60);

        if (signedErr) {
          console.log('Error creating signed URL (HF):', signedErr);
          return null;
        }

        return signedData?.signedUrl || signedData?.signedURL || null;
      }
    }

    // Fallback to Suno if provider is 'suno' or provider not recognized
    const apiKey = Deno.env.get('SUNO_API_KEY');
    const endpoint = Deno.env.get('SUNO_API_ENDPOINT');
    if (!apiKey || !endpoint) return null;

    // Build a simple prompt for the music model. You can extend this to include
    // lyrical hints, instrumentation, length, etc.
    const prompt = `Create a ${musicParams.mood_tag} song at ${musicParams.tempo} BPM in the key of ${musicParams.key}.`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Accept': 'application/json, audio/*'
      },
      body: JSON.stringify({
        prompt,
        tempo: musicParams.tempo,
        key: musicParams.key,
        mood: musicParams.mood_tag,
        // include any other fields your Suno partner/API expects
      }),
      // short timeout is handled by the platform; keep request simple
    });

    if (!res.ok) {
      console.log('Suno API returned non-OK', res.status, await res.text());
      return null;
    }

    // Handle JSON or audio/* responses. JSON may contain audio_base64, audio_url, or job_id.
    const ct = (res.headers.get('content-type') || '').toLowerCase();

    // Helper to upload buffer to storage and return signed URL
    async function uploadBufferToStorage(buf: Uint8Array, ext = 'mp3', contentType = 'audio/mpeg') {
      const filename = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('make-b76ad99d-music')
        .upload(filename, buf, { contentType, upsert: false });

      if (uploadError) {
        console.log('Error uploading generated audio to storage:', uploadError);
        return null;
      }

      const { data: signedData, error: signedErr } = await supabase.storage
        .from('make-b76ad99d-music')
        .createSignedUrl(filename, 60 * 60);

      if (signedErr) {
        console.log('Error creating signed URL:', signedErr);
        return null;
      }

      return signedData?.signedUrl || signedData?.signedURL || null;
    }

    // If the response is JSON, parse and try to resolve audio
    if (ct.includes('application/json')) {
      const json = await res.json();

      // If provider returned a job id, try short polling (useful if provider is async)
      if (json.job_id || json.job?.id) {
        const jobId = json.job_id || json.job?.id;
        const statusUrl = json.status_url || `${endpoint.replace(/\/generate\/?$/, '')}/v1/jobs/${jobId}`;
        // poll up to 30 seconds
        const deadline = Date.now() + 30000;
        while (Date.now() < deadline) {
          try {
            const s = await fetch(statusUrl, { headers: { 'Authorization': `Bearer ${apiKey}`, 'Accept': 'application/json' } });
            if (!s.ok) {
              await new Promise((r) => setTimeout(r, 2000));
              continue;
            }
            const statusJson = await s.json();
            if (statusJson.status === 'completed' && (statusJson.result?.audio_base64 || statusJson.result?.audio_url)) {
              // handle result
              if (statusJson.result.audio_base64) {
                const bin = globalThis.atob(statusJson.result.audio_base64);
                const arr = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                return await uploadBufferToStorage(arr, 'wav', 'audio/wav');
              }
              if (statusJson.result.audio_url) {
                const r2 = await fetch(statusJson.result.audio_url);
                const ab = await r2.arrayBuffer();
                const buf = new Uint8Array(ab);
                // try to infer extension from content-type
                const ct2 = (r2.headers.get('content-type') || '').toLowerCase();
                const ext = ct2.includes('mpeg') || ct2.includes('mp3') ? 'mp3' : 'wav';
                return await uploadBufferToStorage(buf, ext, ct2 || 'audio/mpeg');
              }
            }
          } catch (e) {
            console.log('Polling job status failed, will retry', e);
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
        console.log('Job polling timed out');
        return null;
      }

      // Otherwise expect audio_base64 or audio_url in JSON
      if (json.audio_base64) {
        const binary = globalThis.atob(json.audio_base64);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
        return await uploadBufferToStorage(bytes, 'wav', 'audio/wav');
      }

      if (json.audio_url) {
        const r2 = await fetch(json.audio_url);
        if (!r2.ok) {
          console.log('Failed to fetch audio_url', r2.status);
          return null;
        }
        const ab = await r2.arrayBuffer();
        const buf = new Uint8Array(ab);
        const ct2 = (r2.headers.get('content-type') || '').toLowerCase();
        const ext = ct2.includes('mpeg') || ct2.includes('mp3') ? 'mp3' : 'wav';
        return await uploadBufferToStorage(buf, ext, ct2 || 'audio/mpeg');
      }

      console.log('Suno JSON response missing audio payload keys (audio_base64/audio_url/job_id)');
      return null;
    }

    // If response is audio/*, read raw bytes
    if (ct.startsWith('audio/')) {
      const ab = await res.arrayBuffer();
      const buf = new Uint8Array(ab);
      const ext = ct.includes('mpeg') || ct.includes('mp3') ? 'mp3' : 'wav';
      return await uploadBufferToStorage(buf, ext, ct || 'audio/mpeg');
    }

    console.log('Unhandled Suno response content-type:', ct);
    return null;
  } catch (e) {
    console.log('generateSongWithSuno error:', e);
    return null;
  }
}

// Helper function to verify user
async function verifyUser(request: Request) {
  const accessToken = request.headers.get('Authorization')?.split(' ')[1];
  if (!accessToken) {
    return null;
  }
  
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);
  if (error || !user) {
    return null;
  }
  
  return user;
}

// User signup
app.post('/make-server-b76ad99d/signup', async (c) => {
  try {
    const { email, password, name } = await c.req.json();
    
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { name },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true
    });
    
    if (error) {
      console.log(`Error during signup: ${error.message}`);
      return c.json({ error: error.message }, 400);
    }
    
    // Create user profile
    await kv.set(`user:${data.user.id}:profile`, {
      id: data.user.id,
      name,
      email,
      privacy: 'public',
      createdAt: new Date().toISOString()
    });
    
    return c.json({ user: data.user });
  } catch (error) {
    console.log(`Signup error: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Get user profile
app.get('/make-server-b76ad99d/profile/:userId', async (c) => {
  try {
    const userId = c.req.param('userId');
    const profile = await kv.get(`user:${userId}:profile`);
    
    if (!profile) {
      return c.json({ error: 'Profile not found' }, 404);
    }
    
    return c.json({ profile });
  } catch (error) {
    console.log(`Error fetching profile: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Update user profile
app.put('/make-server-b76ad99d/profile', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const { name, privacy } = await c.req.json();
    const profile = await kv.get(`user:${user.id}:profile`);
    
    const updatedProfile = {
      ...profile,
      name,
      privacy,
      updatedAt: new Date().toISOString()
    };
    
    await kv.set(`user:${user.id}:profile`, updatedProfile);
    
    return c.json({ profile: updatedProfile });
  } catch (error) {
    console.log(`Error updating profile: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Submit daily mood
app.post('/make-server-b76ad99d/mood', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const { text, emoji, color } = await c.req.json();
    const today = new Date().toISOString().split('T')[0];
    
    // Check if mood already submitted today
    const existingMood = await kv.get(`user:${user.id}:mood:${today}`);
    if (existingMood) {
      return c.json({ error: 'Mood already submitted today' }, 400);
    }
    
    // Generate music parameters based on mood
    const musicParams = generateMusicParams(text, emoji, color);
    
    const mood = {
      id: crypto.randomUUID(),
      userId: user.id,
      date: today,
      text,
      emoji,
      color,
      musicParams,
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`user:${user.id}:mood:${today}`, mood);
    
    // Add to user's mood list
    const moodList = await kv.get(`user:${user.id}:moods`) || [];
    moodList.unshift(mood.id);
    await kv.set(`user:${user.id}:moods`, moodList.slice(0, 100)); // Keep last 100
    
    // Try to generate audio via Suno if configured
    let musicUrl: string | null = null;
    try {
      musicUrl = await generateSongWithSuno(musicParams, user.id);
      if (musicUrl) {
        // attach generated url to stored mood
        mood.musicUrl = musicUrl;
        await kv.set(`user:${user.id}:mood:${today}`, mood);
      }
    } catch (e) {
      console.log('Suno generation failed:', e);
    }

    return c.json({ mood, musicParams, musicUrl });
  } catch (error) {
    console.log(`Error submitting mood: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Generate music parameters from mood
function generateMusicParams(text: string, emoji: string, color: string) {
  // Simple mapping logic - can be enhanced with actual AI
  const textLower = text.toLowerCase();
  
  let tempo = 120;
  let key = 'C';
  let mood_tag = 'neutral';
  
  if (textLower.includes('开心') || textLower.includes('快乐') || emoji === '😊' || emoji === '😄') {
    tempo = 140;
    key = 'C';
    mood_tag = 'happy';
  } else if (textLower.includes('悲伤') || textLower.includes('难过') || emoji === '😢' || emoji === '😞') {
    tempo = 80;
    key = 'Am';
    mood_tag = 'sad';
  } else if (textLower.includes('平静') || textLower.includes('放松') || emoji === '😌') {
    tempo = 90;
    key = 'F';
    mood_tag = 'calm';
  } else if (textLower.includes('兴奋') || textLower.includes('激动') || emoji === '🤩' || emoji === '😍') {
    tempo = 160;
    key = 'D';
    mood_tag = 'excited';
  }
  
  return { tempo, key, mood_tag, color };
}

// Get user moods
app.get('/make-server-b76ad99d/moods', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const moodIds = await kv.get(`user:${user.id}:moods`) || [];
    const moods = [];
    
    for (const moodId of moodIds.slice(0, 30)) {
      const moodKeys = await kv.getByPrefix(`user:${user.id}:mood:`);
      for (const mood of moodKeys) {
        if (mood.id === moodId) {
          moods.push(mood);
        }
      }
    }
    
    return c.json({ moods });
  } catch (error) {
    console.log(`Error fetching moods: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Generate weekly single
app.post('/make-server-b76ad99d/weekly-single', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const { weekStart } = await c.req.json();
    
    // Get moods for the week
    const weekMoods = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + i);
      const dateStr = date.toISOString().split('T')[0];
      const mood = await kv.get(`user:${user.id}:mood:${dateStr}`);
      if (mood) {
        weekMoods.push(mood);
      }
    }
    
    if (weekMoods.length === 0) {
      return c.json({ error: 'No moods for this week' }, 400);
    }
    
    const single = {
      id: crypto.randomUUID(),
      userId: user.id,
      type: 'weekly',
      weekStart,
      moods: weekMoods,
      title: `Week of ${weekStart}`,
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`user:${user.id}:single:${single.id}`, single);
    
    // Add to user's singles list
    const singles = await kv.get(`user:${user.id}:singles`) || [];
    singles.unshift(single.id);
    await kv.set(`user:${user.id}:singles`, singles);
    
    return c.json({ single });
  } catch (error) {
    console.log(`Error generating weekly single: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Generate monthly album
app.post('/make-server-b76ad99d/monthly-album', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const { month, year, title } = await c.req.json();
    
    // Get singles for the month
    const singles = await kv.get(`user:${user.id}:singles`) || [];
    const monthlySingles = [];
    
    for (const singleId of singles) {
      const single = await kv.get(`user:${user.id}:single:${singleId}`);
      if (single) {
        const singleDate = new Date(single.weekStart);
        if (singleDate.getMonth() === month && singleDate.getFullYear() === year) {
          monthlySingles.push(single);
        }
      }
    }
    
    if (monthlySingles.length === 0) {
      return c.json({ error: 'No singles for this month' }, 400);
    }
    
    const album = {
      id: crypto.randomUUID(),
      userId: user.id,
      type: 'monthly',
      month,
      year,
      title: title || `${year}-${month + 1} Album`,
      singles: monthlySingles,
      isPublic: false,
      likes: 0,
      createdAt: new Date().toISOString()
    };
    
    await kv.set(`user:${user.id}:album:${album.id}`, album);
    
    // Add to user's albums list
    const albums = await kv.get(`user:${user.id}:albums`) || [];
    albums.unshift(album.id);
    await kv.set(`user:${user.id}:albums`, albums);
    
    return c.json({ album });
  } catch (error) {
    console.log(`Error generating monthly album: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Get user albums
app.get('/make-server-b76ad99d/albums', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const albumIds = await kv.get(`user:${user.id}:albums`) || [];
    const albums = [];
    
    for (const albumId of albumIds) {
      const album = await kv.get(`user:${user.id}:album:${albumId}`);
      if (album) {
        albums.push(album);
      }
    }
    
    return c.json({ albums });
  } catch (error) {
    console.log(`Error fetching albums: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Toggle album public status
app.put('/make-server-b76ad99d/album/:albumId/privacy', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const albumId = c.req.param('albumId');
    const album = await kv.get(`user:${user.id}:album:${albumId}`);
    
    if (!album) {
      return c.json({ error: 'Album not found' }, 404);
    }
    
    album.isPublic = !album.isPublic;
    await kv.set(`user:${user.id}:album:${albumId}`, album);
    
    // Update public albums index
    if (album.isPublic) {
      const publicAlbums = await kv.get('public:albums') || [];
      if (!publicAlbums.includes(`${user.id}:${albumId}`)) {
        publicAlbums.unshift(`${user.id}:${albumId}`);
        await kv.set('public:albums', publicAlbums);
      }
    } else {
      const publicAlbums = await kv.get('public:albums') || [];
      const filtered = publicAlbums.filter((id: string) => id !== `${user.id}:${albumId}`);
      await kv.set('public:albums', filtered);
    }
    
    return c.json({ album });
  } catch (error) {
    console.log(`Error updating album privacy: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Get public albums
app.get('/make-server-b76ad99d/public-albums', async (c) => {
  try {
    const publicAlbumIds = await kv.get('public:albums') || [];
    const albums = [];
    
    for (const id of publicAlbumIds.slice(0, 50)) {
      const [userId, albumId] = id.split(':');
      const album = await kv.get(`user:${userId}:album:${albumId}`);
      if (album && album.isPublic) {
        const profile = await kv.get(`user:${userId}:profile`);
        albums.push({
          ...album,
          userName: profile?.name || 'Unknown'
        });
      }
    }
    
    return c.json({ albums });
  } catch (error) {
    console.log(`Error fetching public albums: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Like album
app.post('/make-server-b76ad99d/album/:userId/:albumId/like', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const userId = c.req.param('userId');
    const albumId = c.req.param('albumId');
    
    const album = await kv.get(`user:${userId}:album:${albumId}`);
    if (!album) {
      return c.json({ error: 'Album not found' }, 404);
    }
    
    const likeKey = `user:${user.id}:liked:${userId}:${albumId}`;
    const alreadyLiked = await kv.get(likeKey);
    
    if (alreadyLiked) {
      // Unlike
      await kv.del(likeKey);
      album.likes = Math.max(0, album.likes - 1);
    } else {
      // Like
      await kv.set(likeKey, true);
      album.likes = (album.likes || 0) + 1;
    }
    
    await kv.set(`user:${userId}:album:${albumId}`, album);
    
    return c.json({ album, liked: !alreadyLiked });
  } catch (error) {
    console.log(`Error liking album: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Add comment
app.post('/make-server-b76ad99d/album/:userId/:albumId/comment', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const userId = c.req.param('userId');
    const albumId = c.req.param('albumId');
    const { text } = await c.req.json();
    
    const profile = await kv.get(`user:${user.id}:profile`);
    
    const comment = {
      id: crypto.randomUUID(),
      userId: user.id,
      userName: profile?.name || 'Unknown',
      text,
      createdAt: new Date().toISOString()
    };
    
    const comments = await kv.get(`album:${userId}:${albumId}:comments`) || [];
    comments.unshift(comment);
    await kv.set(`album:${userId}:${albumId}:comments`, comments.slice(0, 100));
    
    return c.json({ comment });
  } catch (error) {
    console.log(`Error adding comment: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Get comments
app.get('/make-server-b76ad99d/album/:userId/:albumId/comments', async (c) => {
  try {
    const userId = c.req.param('userId');
    const albumId = c.req.param('albumId');
    
    const comments = await kv.get(`album:${userId}:${albumId}:comments`) || [];
    
    return c.json({ comments });
  } catch (error) {
    console.log(`Error fetching comments: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Follow user
app.post('/make-server-b76ad99d/follow/:targetUserId', async (c) => {
  try {
    const user = await verifyUser(c.req.raw);
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const targetUserId = c.req.param('targetUserId');
    
    if (user.id === targetUserId) {
      return c.json({ error: 'Cannot follow yourself' }, 400);
    }
    
    const followKey = `user:${user.id}:following:${targetUserId}`;
    const isFollowing = await kv.get(followKey);
    
    if (isFollowing) {
      // Unfollow
      await kv.del(followKey);
      
      const following = await kv.get(`user:${user.id}:following`) || [];
      await kv.set(`user:${user.id}:following`, following.filter((id: string) => id !== targetUserId));
      
      const followers = await kv.get(`user:${targetUserId}:followers`) || [];
      await kv.set(`user:${targetUserId}:followers`, followers.filter((id: string) => id !== user.id));
      
      return c.json({ following: false });
    } else {
      // Follow
      await kv.set(followKey, true);
      
      const following = await kv.get(`user:${user.id}:following`) || [];
      following.push(targetUserId);
      await kv.set(`user:${user.id}:following`, following);
      
      const followers = await kv.get(`user:${targetUserId}:followers`) || [];
      followers.push(user.id);
      await kv.set(`user:${targetUserId}:followers`, followers);
      
      return c.json({ following: true });
    }
  } catch (error) {
    console.log(`Error following user: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

// Webhook endpoint for async provider callbacks (Suno/HF)
// Expected JSON body example:
// { job_id: 'job_123', user_id: 'user-uuid', mood_date: '2025-11-13', audio_url: 'https://...' }
app.post('/suno-webhook', async (c) => {
  try {
    const body = await c.req.json();

    // Optional signature verification
    const secret = Deno.env.get('SUNO_WEBHOOK_SECRET');
    const sigHeader = c.req.headers.get('x-suno-signature') || c.req.headers.get('x-signature');
    if (secret && sigHeader) {
      try {
        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        const payload = encoder.encode(JSON.stringify(body));
        const sigBytes = Uint8Array.from(Buffer.from(sigHeader, 'hex'));
        const ok = await crypto.subtle.verify('HMAC', key, sigBytes, payload);
        if (!ok) {
          console.log('Webhook signature mismatch');
          return c.json({ error: 'invalid_signature' }, 401);
        }
      } catch (e) {
        console.log('Webhook signature verification failed', e);
        return c.json({ error: 'signature_verification_failed' }, 400);
      }
    }

    const { job_id, user_id, mood_date, audio_url, audio_base64 } = body as any;
    if (!user_id || !mood_date) {
      return c.json({ error: 'missing user_id or mood_date' }, 400);
    }

    let musicUrl: string | null = null;

    if (audio_base64) {
      const binary = globalThis.atob(audio_base64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
      // upload
      const filename = `${user_id}/${crypto.randomUUID()}.wav`;
      const { error: uploadError } = await supabase.storage
        .from('make-b76ad99d-music')
        .upload(filename, bytes, { contentType: 'audio/wav', upsert: false });
      if (!uploadError) {
        const { data: signedData } = await supabase.storage.from('make-b76ad99d-music').createSignedUrl(filename, 60 * 60);
        musicUrl = signedData?.signedUrl || signedData?.signedURL || null;
      } else {
        console.log('Webhook upload error', uploadError);
      }
    } else if (audio_url) {
      try {
        const r = await fetch(audio_url);
        const ab = await r.arrayBuffer();
        const bytes = new Uint8Array(ab);
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        const ext = ct.includes('mpeg') || ct.includes('mp3') ? 'mp3' : 'wav';
        const filename = `${user_id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from('make-b76ad99d-music')
          .upload(filename, bytes, { contentType: ct || 'audio/mpeg', upsert: false });
        if (!uploadError) {
          const { data: signedData } = await supabase.storage.from('make-b76ad99d-music').createSignedUrl(filename, 60 * 60);
          musicUrl = signedData?.signedUrl || signedData?.signedURL || null;
        } else {
          console.log('Webhook fetch/upload error', uploadError);
        }
      } catch (e) {
        console.log('Webhook fetch failed', e);
      }
    }

    if (musicUrl) {
      try {
        const moodKey = `user:${user_id}:mood:${mood_date}`;
        const mood = await kv.get(moodKey);
        if (mood) {
          mood.musicUrl = musicUrl;
          await kv.set(moodKey, mood);
        }
      } catch (e) {
        console.log('Failed to attach musicUrl to mood', e);
      }
    }

    return c.json({ ok: true, musicUrl });
  } catch (e) {
    console.log('Webhook handler error', e);
    return c.json({ error: String(e) }, 500);
  }
});

Deno.serve(app.fetch);
