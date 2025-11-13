import { useState } from 'react';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { Smile, Palette, Music, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from './ui/button';
import SynthFallback from './SynthFallback';
import { Textarea } from './ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';

interface MoodInputProps {
  session: any;
}

const EMOJI_OPTIONS = [
  '😊', '😄', '😍', '🤩', '😌', '😎', '🥰', '😇',
  '😢', '😞', '😔', '😟', '😫', '😩', '😤', '😠',
  '😴', '🤔', '🤗', '😐', '😑', '🙃', '😅', '😂'
];

const COLOR_OPTIONS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
  '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B4D9', '#A8E6CF',
  '#FFD93D', '#6BCB77', '#4D96FF', '#FF9ECD', '#C4B5FD'
];

export function MoodInput({ session }: MoodInputProps) {
  const [text, setText] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [musicParams, setMusicParams] = useState<any>(null);
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/mood`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            text,
            emoji: selectedEmoji,
            color: selectedColor
          })
        }
      );

      const data = await response.json();

      if (data.error) {
        setError(data.error);
      } else {
        setSuccess(true);
        setMusicParams(data.musicParams);
        setMusicUrl(data.musicUrl || null);
        setText('');
        setSelectedEmoji('');
        setSelectedColor('');
      }
    } catch (err) {
      console.error('Error submitting mood:', err);
      setError('提交失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  if (success && musicParams) {
    return (
      <div className="max-w-2xl mx-auto">
        <Card className="bg-gradient-to-br from-green-50 to-blue-50 border-green-200">
          <CardHeader>
            <div className="flex items-center gap-3 mb-2">
              <CheckCircle className="w-8 h-8 text-green-600" />
              <CardTitle className="text-green-800">心情记录成功！</CardTitle>
            </div>
            <CardDescription className="text-green-700">
              您的心情已转化为音乐参数
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-white rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">音乐速度 (BPM)</span>
                <span className="text-2xl text-purple-600">{musicParams.tempo}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">音乐调性</span>
                <span className="text-2xl text-blue-600">{musicParams.key}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">情绪标签</span>
                <span className="text-lg text-pink-600 capitalize">{musicParams.mood_tag}</span>
              </div>
            </div>

            {musicUrl ? (
              <div className="p-4 bg-gray-50 rounded-lg">
                <Label>试听生成的曲目</Label>
                <audio controls src={musicUrl} className="w-full mt-2" />
              </div>
            ) : (
              <div className="p-4 bg-gray-50 rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <Label>未检测到远程音频</Label>
                  <Button onClick={() => setShowFallback((s) => !s)}>{showFallback ? '关闭占位试听' : '试听占位音乐'}</Button>
                </div>
                {showFallback && musicParams && <SynthFallback musicParams={musicParams} />}
              </div>
            )}

            <div className="bg-blue-50 p-4 rounded-lg">
              <p className="text-sm text-blue-800">
                💡 继续记录7天心情，系统将自动为您生成周单曲！记录一个月的心情，可以生成完整的月专辑。
              </p>
            </div>

            <Button
              onClick={() => {
                setSuccess(false);
                setMusicParams(null);
              }}
              className="w-full"
            >
              继续记录
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Music className="w-6 h-6 text-purple-600" />
            记录今日心情
          </CardTitle>
          <CardDescription>
            描述您的心情，选择一个表情和颜色，我们将为您生成专属音乐
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Text Input */}
            <div className="space-y-2">
              <Label htmlFor="moodText">今天感觉如何？</Label>
              <Textarea
                id="moodText"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="描述一下你今天的心情..."
                required
                rows={4}
                className="resize-none"
              />
            </div>

            {/* Emoji Selector */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Smile className="w-4 h-4" />
                选择一个表情
              </Label>
              <div className="grid grid-cols-8 gap-2">
                {EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setSelectedEmoji(emoji)}
                    className={`text-2xl p-3 rounded-lg transition-all hover:scale-110 ${
                      selectedEmoji === emoji
                        ? 'bg-purple-100 ring-2 ring-purple-500'
                        : 'bg-gray-100 hover:bg-gray-200'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Selector */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Palette className="w-4 h-4" />
                选择代表心情的颜色
              </Label>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                {COLOR_OPTIONS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`w-12 h-12 rounded-lg transition-all hover:scale-110 ${
                      selectedColor === color
                        ? 'ring-4 ring-offset-2 ring-gray-400'
                        : 'hover:ring-2 hover:ring-gray-300'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 text-red-600 p-4 rounded-lg">
                <AlertCircle className="w-5 h-5" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || !text || !selectedEmoji || !selectedColor}
              className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700"
            >
              {loading ? '生成音乐中...' : '提交心情'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
