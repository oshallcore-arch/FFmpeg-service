import express from 'express';
import cors from 'cors';
import { spawn } from 'child_process';
import fs from 'fs';
import { randomUUID } from 'crypto';

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

app.post('/render', async (req, res) => {
  try {
    const { imageBase64, audioBase64 } = req.body;

    if (!imageBase64 || !audioBase64) {
      return res.status(400).json({ error: 'imageBase64 and audioBase64 are required' });
    }

    const id = randomUUID();
    const imagePath = `/tmp/image-${id}.png`;
    const audioPath = `/tmp/audio-${id}.mp3`;
    const outputPath = `/tmp/output-${id}.mp4`;

    // Decode and write inputs
    fs.writeFileSync(imagePath, Buffer.from(imageBase64, 'base64'));
    fs.writeFileSync(audioPath, Buffer.from(audioBase64, 'base64'));

    const args = [
      '-loop', '1',
      '-i', imagePath,
      '-i', audioPath,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-vf', 'scale=1080:1920',
      '-shortest',
      '-y',
      outputPath
    ];

    const ffmpeg = spawn('ffmpeg', args);

    ffmpeg.stderr.on('data', (data) => {
      console.error('ffmpeg:', data.toString());
    });

    ffmpeg.on('close', (code) => {
      try {
        if (code !== 0) {
          console.error('FFmpeg exited with code', code);
          return res.status(500).json({ error: 'FFmpeg failed', code });
        }

        const videoBuffer = fs.readFileSync(outputPath);
        const videoBase64 = videoBuffer.toString('base64');

        // Cleanup
        fs.unlinkSync(imagePath);
        fs.unlinkSync(audioPath);
        fs.unlinkSync(outputPath);

        return res.json({ videoBase64 });
      } catch (err) {
        console.error(err);
        return res.status(500).json({ error: 'Post-processing failed' });
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`FFmpeg service listening on port ${port}`);
});
