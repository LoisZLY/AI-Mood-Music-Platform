import { useState, useEffect } from 'react';
import { projectId } from '../utils/supabase/info';
import { Music, Heart, MessageCircle, User } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Textarea } from './ui/textarea';

interface PublicFeedProps {
  session: any;
}

export function PublicFeed({ session }: PublicFeedProps) {
  const [albums, setAlbums] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAlbum, setSelectedAlbum] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    fetchPublicAlbums();
  }, []);

  const fetchPublicAlbums = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/public-albums`,
        {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );
      const data = await response.json();
      if (data.albums) {
        setAlbums(data.albums);
      }
    } catch (error) {
      console.error('Error fetching public albums:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleLike = async (album: any) => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/album/${album.userId}/${album.id}/like`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );

      const data = await response.json();
      if (data.album) {
        setAlbums(albums.map(a => 
          a.id === album.id && a.userId === album.userId ? { ...a, likes: data.album.likes } : a
        ));
        if (selectedAlbum?.id === album.id) {
          setSelectedAlbum({ ...selectedAlbum, likes: data.album.likes });
        }
      }
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  const openAlbumDetail = async (album: any) => {
    setSelectedAlbum(album);
    fetchComments(album);
  };

  const fetchComments = async (album: any) => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/album/${album.userId}/${album.id}/comments`,
        {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );
      const data = await response.json();
      if (data.comments) {
        setComments(data.comments);
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
    }
  };

  const submitComment = async () => {
    if (!newComment.trim() || !selectedAlbum) return;

    setSubmittingComment(true);
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/album/${selectedAlbum.userId}/${selectedAlbum.id}/comment`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({ text: newComment })
        }
      );

      const data = await response.json();
      if (data.comment) {
        setComments([data.comment, ...comments]);
        setNewComment('');
      }
    } catch (error) {
      console.error('Error submitting comment:', error);
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <Music className="w-12 h-12 text-purple-600 animate-pulse mx-auto mb-4" />
          <p className="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-2xl text-gray-900">发现音乐</h2>
          <p className="text-gray-600">探索其他用户分享的音乐专辑</p>
        </div>

        {/* Albums Grid */}
        {albums.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <Music className="w-16 h-16 mx-auto mb-4 text-gray-400" />
              <h3 className="text-gray-900 mb-2">暂无公开专辑</h3>
              <p className="text-gray-600">
                成为第一个分享音乐的人吧！
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {albums.map((album) => (
              <Card 
                key={`${album.userId}-${album.id}`} 
                className="hover:shadow-lg transition-shadow cursor-pointer"
                onClick={() => openAlbumDetail(album)}
              >
                <CardHeader>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-blue-500 rounded-full flex items-center justify-center">
                      <User className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-sm text-gray-600">{album.userName}</span>
                  </div>
                  <CardTitle className="line-clamp-2">{album.title}</CardTitle>
                  <CardDescription>
                    {new Date(album.createdAt).toLocaleDateString('zh-CN')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-gradient-to-br from-purple-100 to-blue-100 rounded-lg p-6 flex items-center justify-center">
                    <Music className="w-16 h-16 text-purple-600" />
                  </div>

                  <div className="flex items-center gap-4 text-sm">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLike(album);
                      }}
                      className="flex items-center gap-1 text-gray-600 hover:text-red-600 transition-colors"
                    >
                      <Heart className="w-4 h-4" />
                      <span>{album.likes || 0}</span>
                    </button>
                    <div className="flex items-center gap-1 text-gray-600">
                      <MessageCircle className="w-4 h-4" />
                      <span>评论</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Album Detail Dialog */}
      <Dialog open={!!selectedAlbum} onOpenChange={() => setSelectedAlbum(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          {selectedAlbum && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-blue-500 rounded-full flex items-center justify-center">
                    <User className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <DialogTitle>{selectedAlbum.title}</DialogTitle>
                    <p className="text-sm text-gray-600">{selectedAlbum.userName}</p>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-6">
                {/* Album Cover */}
                <div className="bg-gradient-to-br from-purple-100 to-blue-100 rounded-xl p-12 flex items-center justify-center">
                  <Music className="w-24 h-24 text-purple-600" />
                </div>

                {/* Album Info */}
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">创建时间</span>
                    <span className="text-gray-900">
                      {new Date(selectedAlbum.createdAt).toLocaleDateString('zh-CN')}
                    </span>
                  </div>
                  {selectedAlbum.singles && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">单曲数量</span>
                      <span className="text-gray-900">{selectedAlbum.singles.length}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">点赞数</span>
                    <span className="text-gray-900">{selectedAlbum.likes || 0}</span>
                  </div>
                </div>

                {/* Like Button */}
                <Button
                  onClick={() => toggleLike(selectedAlbum)}
                  variant="outline"
                  className="w-full flex items-center gap-2"
                >
                  <Heart className="w-4 h-4" />
                  点赞
                </Button>

                {/* Comments Section */}
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-gray-900">
                    <MessageCircle className="w-5 h-5" />
                    评论
                  </h3>

                  {/* Add Comment */}
                  <div className="space-y-2">
                    <Textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="写下您的评论..."
                      rows={3}
                      className="resize-none"
                    />
                    <Button
                      onClick={submitComment}
                      disabled={!newComment.trim() || submittingComment}
                      className="w-full"
                    >
                      {submittingComment ? '发送中...' : '发送评论'}
                    </Button>
                  </div>

                  {/* Comments List */}
                  <div className="space-y-3">
                    {comments.length === 0 ? (
                      <p className="text-center text-gray-500 py-4">暂无评论</p>
                    ) : (
                      comments.map((comment) => (
                        <div key={comment.id} className="bg-gray-50 rounded-lg p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <div className="w-6 h-6 bg-gradient-to-br from-purple-400 to-blue-400 rounded-full flex items-center justify-center">
                              <User className="w-3 h-3 text-white" />
                            </div>
                            <span className="text-sm text-gray-900">{comment.userName}</span>
                            <span className="text-xs text-gray-500">
                              {new Date(comment.createdAt).toLocaleDateString('zh-CN')}
                            </span>
                          </div>
                          <p className="text-gray-700 text-sm">{comment.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
