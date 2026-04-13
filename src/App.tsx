import { useState, useEffect } from 'react';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, onSnapshot, query, where, addDoc, serverTimestamp, doc, updateDoc, deleteDoc, getDocs, setDoc, getDoc } from 'firebase/firestore';
import { Location, TrafficReport, Review, UserProfile } from './types';
import { FAMOUS_LOCATIONS } from './constants';
import MapView from './components/MapView';
import { moderateLocationSubmission } from './services/geminiService';

import { 
  Search, 
  Plus, 
  Navigation, 
  MessageSquare, 
  Users, 
  TrafficCone, 
  Map as MapIcon, 
  User as UserIcon,
  LogOut,
  Star,
  ChevronRight,
  Info,
  X,
  Send,
  MapPin,
  AlertCircle,
  AlertTriangle,
  Utensils,
  Camera
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { toast, Toaster } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [trafficReports, setTrafficReports] = useState<TrafficReport[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(null);
  const [isAddingLocation, setIsAddingLocation] = useState(false);
  const [isReportingTraffic, setIsReportingTraffic] = useState(false);
  const [mapCenter, setMapCenter] = useState<[number, number]>([20.8449, 106.6881]); // Hai Phong center
  const [userLatLng, setUserLatLng] = useState<[number, number] | null>(null);
  const [newLocation, setNewLocation] = useState({ name: '', address: '', description: '', category: '' });
  const [tempCoords, setTempCoords] = useState<{ lat: number, lng: number } | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [newReview, setNewReview] = useState({ rating: 5, comment: '' });
  const [isReviewing, setIsReviewing] = useState(false);

  // Seed data
  useEffect(() => {
    if (userProfile?.role === 'admin' || user?.email === 'tae.eng1107@gmail.com') {
      import('./services/seedService').then(m => m.seedFamousLocations());
    }
  }, [user, userProfile]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        if (!userDoc.exists()) {
          const profile: UserProfile = {
            uid: u.uid,
            displayName: u.displayName || 'User',
            photoURL: u.photoURL || '',
            email: u.email || '',
            friends: [],
            role: 'user'
          };
          await setDoc(doc(db, 'users', u.uid), profile);
          setUserProfile(profile);
        } else {
          setUserProfile(userDoc.data() as UserProfile);
        }
      } else {
        setUserProfile(null);
      }
    });
    return unsubscribe;
  }, []);

  // Geolocation
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setUserLatLng([pos.coords.latitude, pos.coords.longitude]);
      });
    }
  }, []);

  // Firestore listeners
  useEffect(() => {
    const q = query(collection(db, 'locations'), where('status', '==', 'approved'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const locs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Location));
      // Merge with famous locations if they aren't in DB yet
      // In a real app, we'd seed these once
      setLocations(locs);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'trafficReports'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reports = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TrafficReport));
      setTrafficReports(reports);
    });
    return unsubscribe;
  }, []);

  // Listen for reviews when a location is selected
  useEffect(() => {
    if (selectedLocation) {
      const q = query(collection(db, `locations/${selectedLocation.id}/reviews`));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const revs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Review));
        setReviews(revs);
      });
      return unsubscribe;
    }
  }, [selectedLocation]);

  const handleAddLocation = async () => {
    if (!user || !tempCoords) return;
    
    toast.promise(moderateLocationSubmission(newLocation.name, newLocation.description), {
      loading: 'AI đang kiểm duyệt nội dung...',
      success: (res) => {
        if (res.approved) {
          addDoc(collection(db, 'locations'), {
            ...newLocation,
            coordinates: tempCoords,
            status: 'approved', // Auto-approve for demo if AI says yes
            submittedBy: user.uid,
            rating: 5,
            reviewCount: 0,
            isFamous: false,
            type: 'food',
            createdAt: serverTimestamp()
          });
          setIsAddingLocation(false);
          setNewLocation({ name: '', address: '', description: '', category: '' });
          return 'Địa điểm đã được thêm thành công!';
        } else {
          throw new Error(res.reason);
        }
      },
      error: (err) => `Không thể thêm địa điểm: ${err.message}`
    });
  };

  const handleReportTraffic = async (type: TrafficReport['type']) => {
    if (!user || !userLatLng) {
      toast.error("Vui lòng đăng nhập và bật định vị để báo cáo giao thông");
      return;
    }
    await addDoc(collection(db, 'trafficReports'), {
      userId: user.uid,
      coordinates: { lat: userLatLng[0], lng: userLatLng[1] },
      type,
      createdAt: serverTimestamp()
    });
    setIsReportingTraffic(false);
    toast.success("Cảm ơn bạn đã báo cáo tình hình giao thông!");
  };

  const handleAddReview = async () => {
    if (!user || !selectedLocation) return;
    const reviewData = {
      locationId: selectedLocation.id,
      userId: user.uid,
      userName: user.displayName,
      rating: newReview.rating,
      comment: newReview.comment,
      createdAt: serverTimestamp()
    };
    await addDoc(collection(db, `locations/${selectedLocation.id}/reviews`), reviewData);
    
    // Update location rating (simplified logic)
    const newCount = selectedLocation.reviewCount + 1;
    const newRating = ((selectedLocation.rating * selectedLocation.reviewCount) + newReview.rating) / newCount;
    
    await updateDoc(doc(db, 'locations', selectedLocation.id), {
      rating: newRating,
      reviewCount: newCount
    });

    // Check if rating is too low (e.g., < 2.0 after several reviews)
    if (newCount > 5 && newRating < 2.0) {
      await deleteDoc(doc(db, 'locations', selectedLocation.id));
      setSelectedLocation(null);
      toast.error("Địa điểm đã bị xóa do nhận quá nhiều đánh giá xấu.");
    }

    setIsReviewing(false);
    setNewReview({ rating: 5, comment: '' });
    toast.success("Cảm ơn bạn đã đánh giá!");
  };

  const filteredLocations = locations.filter(loc => {
    if (searchQuery.toLowerCase() === 'famous') return loc.isFamous;
    if (searchQuery.toLowerCase() === 'checkin') return loc.type === 'checkin';
    return loc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
           loc.category?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleNavigate = (loc: Location) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${loc.coordinates.lat},${loc.coordinates.lng}`;
    window.open(url, '_blank');
  };

  return (
    <div className="flex flex-col h-screen bg-teal-50 font-sans text-slate-900 overflow-hidden">
      <Toaster position="top-center" />
      
      {/* Header / Search Bar */}
      <header className="p-4 bg-white/80 backdrop-blur-md shadow-sm z-20 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-teal-200">
              <MapIcon size={24} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-teal-900 leading-tight">HP Food Tour</h1>
              <p className="text-[10px] text-teal-600 font-medium uppercase tracking-wider">Hải Phòng City</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={
                  <Avatar className="w-9 h-9 border-2 border-teal-100 cursor-pointer hover:border-teal-300 transition-colors">
                    <AvatarImage src={user.photoURL || ''} />
                    <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
                  </Avatar>
                } />
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel>Tài khoản của tôi</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => toast.info("Tính năng kết bạn đang phát triển")}>
                    <Users className="mr-2 h-4 w-4" /> Bạn bè
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={logout}>
                    <LogOut className="mr-2 h-4 w-4" /> Đăng xuất
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button size="sm" variant="outline" className="border-teal-200 text-teal-700" onClick={signInWithGoogle}>
                Đăng nhập
              </Button>
            )}
          </div>
        </div>

        <div className="relative group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-400 group-focus-within:text-teal-600 transition-colors" size={18} />
          <Input 
            placeholder="Tìm món ngon Hải Phòng..." 
            className="pl-10 bg-teal-50/50 border-teal-100 focus:border-teal-300 focus:ring-teal-200 rounded-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <ScrollArea className="w-full whitespace-nowrap pb-2">
          <div className="flex gap-2">
            <Badge 
              variant={searchQuery === '' ? 'default' : 'outline'} 
              className="cursor-pointer rounded-full px-4 py-1.5"
              onClick={() => setSearchQuery('')}
            >
              Tất cả
            </Badge>
            <Badge 
              variant={searchQuery === 'famous' ? 'default' : 'outline'} 
              className="cursor-pointer rounded-full px-4 py-1.5 bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
              onClick={() => setSearchQuery('famous')}
            >
              <Star size={12} className="mr-1 fill-amber-500 text-amber-500" /> Nổi tiếng
            </Badge>
            <Badge 
              variant={searchQuery === 'checkin' ? 'default' : 'outline'} 
              className="cursor-pointer rounded-full px-4 py-1.5 bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100"
              onClick={() => setSearchQuery('checkin')}
            >
              <Camera size={12} className="mr-1" /> Check-in đẹp
            </Badge>
            <Badge 
              variant={searchQuery === 'Bánh Đa Cua' ? 'default' : 'outline'} 
              className="cursor-pointer rounded-full px-4 py-1.5"
              onClick={() => setSearchQuery('Bánh Đa Cua')}
            >
              Bánh Đa Cua
            </Badge>
            <Badge 
              variant={searchQuery === 'Bánh Mì Cay' ? 'default' : 'outline'} 
              className="cursor-pointer rounded-full px-4 py-1.5"
              onClick={() => setSearchQuery('Bánh Mì Cay')}
            >
              Bánh Mì Cay
            </Badge>
            <Badge 
              variant={searchQuery === 'Ốc' ? 'default' : 'outline'} 
              className="cursor-pointer rounded-full px-4 py-1.5"
              onClick={() => setSearchQuery('Ốc')}
            >
              Ốc Hải Phòng
            </Badge>
          </div>
        </ScrollArea>
      </header>

      {/* Main Map Area */}
      <main className="flex-1 relative">
        <MapView 
          locations={filteredLocations} 
          trafficReports={trafficReports}
          center={mapCenter}
          userLocation={userLatLng}
          onMarkerClick={(loc) => setSelectedLocation(loc)}
          onMapClick={(latlng) => {
            if (isAddingLocation) {
              setTempCoords(latlng);
            }
          }}
        />

        {/* Floating Action Buttons */}
        <div className="absolute bottom-6 right-4 flex flex-col gap-3 z-10">
          <Button 
            size="icon" 
            className="w-12 h-12 rounded-full bg-white text-teal-600 shadow-xl hover:bg-teal-50 border border-teal-100"
            onClick={() => {
              if (userLatLng) setMapCenter(userLatLng);
            }}
          >
            <Navigation size={24} />
          </Button>
          
          <Sheet open={isReportingTraffic} onOpenChange={setIsReportingTraffic}>
            <SheetTrigger render={
              <Button size="icon" className="w-12 h-12 rounded-full bg-red-500 text-white shadow-xl hover:bg-red-600">
                <TrafficCone size={24} />
              </Button>
            } />
            <SheetContent side="bottom" className="rounded-t-3xl h-[40vh]">
              <SheetHeader>
                <SheetTitle>Báo cáo giao thông</SheetTitle>
                <SheetDescription>Chia sẻ tình hình giao thông tại vị trí của bạn</SheetDescription>
              </SheetHeader>
              <div className="grid grid-cols-2 gap-4 mt-6">
                <Button variant="outline" className="h-24 flex flex-col gap-2 border-red-100 bg-red-50 hover:bg-red-100" onClick={() => handleReportTraffic('heavy')}>
                  <div className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center text-white">
                    <AlertCircle size={20} />
                  </div>
                  Tắc đường
                </Button>
                <Button variant="outline" className="h-24 flex flex-col gap-2 border-blue-100 bg-blue-50 hover:bg-blue-100" onClick={() => handleReportTraffic('police')}>
                  <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white">
                    <Users size={20} />
                  </div>
                  Chốt GT
                </Button>
                <Button variant="outline" className="h-24 flex flex-col gap-2 border-orange-100 bg-orange-50 hover:bg-orange-100" onClick={() => handleReportTraffic('accident')}>
                  <div className="w-10 h-10 rounded-full bg-orange-500 flex items-center justify-center text-white">
                    <AlertTriangle size={20} />
                  </div>
                  Sự cố
                </Button>
                <Button variant="outline" className="h-24 flex flex-col gap-2 border-green-100 bg-green-50 hover:bg-green-100" onClick={() => handleReportTraffic('clear')}>
                  <div className="w-10 h-10 rounded-full bg-green-500 flex items-center justify-center text-white">
                    <MapIcon size={20} />
                  </div>
                  Thông thoáng
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          <Dialog open={isAddingLocation} onOpenChange={setIsAddingLocation}>
            <DialogTrigger render={
              <Button size="icon" className="w-12 h-12 rounded-full bg-teal-600 text-white shadow-xl hover:bg-teal-700">
                <Plus size={24} />
              </Button>
            } />
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Đề xuất quán ngon</DialogTitle>
                <DialogDescription>
                  {tempCoords ? "Vui lòng nhập thông tin quán ăn" : "Vui lòng nhấn vào bản đồ để chọn vị trí quán ăn"}
                </DialogDescription>
              </DialogHeader>
              {tempCoords ? (
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="name">Tên quán</Label>
                    <Input id="name" value={newLocation.name} onChange={(e) => setNewLocation({...newLocation, name: e.target.value})} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="category">Món chính</Label>
                    <Input id="category" placeholder="vd: Bánh đa cua, Bún chả..." value={newLocation.category} onChange={(e) => setNewLocation({...newLocation, category: e.target.value})} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="address">Địa chỉ</Label>
                    <Input id="address" value={newLocation.address} onChange={(e) => setNewLocation({...newLocation, address: e.target.value})} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="desc">Mô tả / Review ngắn</Label>
                    <Textarea id="desc" value={newLocation.description} onChange={(e) => setNewLocation({...newLocation, description: e.target.value})} />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-teal-600">
                  <MapPin size={48} className="animate-bounce mb-4" />
                  <p className="text-center font-medium">Chọn vị trí trên bản đồ trước</p>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsAddingLocation(false)}>Hủy</Button>
                <Button disabled={!tempCoords || !newLocation.name} onClick={handleAddLocation}>Gửi đề xuất</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Location Detail Sheet */}
        <Sheet open={!!selectedLocation} onOpenChange={(open) => !open && setSelectedLocation(null)}>
          <SheetContent side="bottom" className="rounded-t-3xl h-[85vh] p-0 overflow-hidden border-none">
            {selectedLocation && (
              <div className="flex flex-col h-full bg-white">
                <div className="relative h-48 bg-teal-100">
                  <img 
                    src={selectedLocation.imageUrl || `https://picsum.photos/seed/${selectedLocation.name}/800/400`} 
                    className="w-full h-full object-cover"
                    alt={selectedLocation.name}
                  />
                  <Button 
                    size="icon" 
                    variant="ghost" 
                    className="absolute top-4 right-4 bg-black/20 backdrop-blur-md text-white hover:bg-black/40 rounded-full"
                    onClick={() => setSelectedLocation(null)}
                  >
                    <X size={20} />
                  </Button>
                  {selectedLocation.isFamous && (
                    <Badge className="absolute top-4 left-4 bg-teal-600 hover:bg-teal-600">Sở Du Lịch Đề Xuất</Badge>
                  )}
                </div>

                <div className="px-6 py-4 flex-1 overflow-hidden flex flex-col">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900">{selectedLocation.name}</h2>
                      <p className="text-teal-600 font-medium">{selectedLocation.category}</p>
                    </div>
                    <div className="flex flex-col items-end">
                      <div className="flex items-center gap-1 bg-yellow-50 px-2 py-1 rounded-lg border border-yellow-100">
                        <Star size={16} className="fill-yellow-400 text-yellow-400" />
                        <span className="font-bold text-yellow-700">{selectedLocation.rating.toFixed(1)}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1">{selectedLocation.reviewCount} đánh giá</span>
                    </div>
                  </div>

                  <div className="flex gap-2 mb-6">
                    <Button className="flex-1 bg-teal-600 hover:bg-teal-700 gap-2" onClick={() => handleNavigate(selectedLocation)}>
                      <Navigation size={18} /> Chỉ đường
                    </Button>
                    <Button variant="outline" className="flex-1 border-teal-200 text-teal-700 gap-2" onClick={() => {
                      if (navigator.share) {
                        navigator.share({
                          title: selectedLocation.name,
                          text: `Thử ngay món ${selectedLocation.category} tại ${selectedLocation.name} nhé!`,
                          url: window.location.href
                        });
                      } else {
                        toast.info("Đã sao chép liên kết!");
                      }
                    }}>
                      <Send size={18} /> Chia sẻ
                    </Button>
                  </div>

                  <Tabs defaultValue="info" className="flex-1 flex flex-col overflow-hidden">
                    <TabsList className="grid w-full grid-cols-2 bg-teal-50/50 p-1">
                      <TabsTrigger value="info">Thông tin</TabsTrigger>
                      <TabsTrigger value="reviews">Đánh giá ({reviews.length})</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="info" className="flex-1 mt-4 overflow-hidden">
                      <ScrollArea className="h-full pr-4">
                        <div className="space-y-4">
                          <div className="flex items-start gap-3">
                            <MapPin className="text-teal-500 mt-1 shrink-0" size={20} />
                            <p className="text-sm text-slate-600">{selectedLocation.address}</p>
                          </div>
                          <div className="flex items-start gap-3">
                            <Info className="text-teal-500 mt-1 shrink-0" size={20} />
                            <p className="text-sm text-slate-600 leading-relaxed">{selectedLocation.description}</p>
                          </div>
                          <Separator />
                          <div className="bg-teal-50 p-4 rounded-2xl border border-teal-100">
                            <h4 className="font-bold text-teal-900 mb-2 flex items-center gap-2">
                              <Star size={16} /> Tại sao nên thử?
                            </h4>
                            <p className="text-xs text-teal-700 leading-relaxed">
                              Đây là một trong những địa điểm được cộng đồng Food Tour Hải Phòng đánh giá cao nhất về chất lượng và giá cả.
                            </p>
                          </div>
                        </div>
                      </ScrollArea>
                    </TabsContent>

                    <TabsContent value="reviews" className="flex-1 mt-4 overflow-hidden flex flex-col">
                      <ScrollArea className="flex-1 pr-4">
                        <div className="space-y-4 mb-4">
                          {reviews.length > 0 ? reviews.map(rev => (
                            <div key={rev.id} className="bg-slate-50 p-3 rounded-xl">
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-bold text-sm">{rev.userName}</span>
                                <div className="flex items-center gap-0.5">
                                  {[...Array(5)].map((_, i) => (
                                    <Star key={i} size={10} className={i < rev.rating ? "fill-yellow-400 text-yellow-400" : "text-slate-300"} />
                                  ))}
                                </div>
                              </div>
                              <p className="text-xs text-slate-600">{rev.comment}</p>
                            </div>
                          )) : (
                            <div className="text-center py-10 text-slate-400">
                              <MessageSquare size={32} className="mx-auto mb-2 opacity-20" />
                              <p className="text-sm">Chưa có đánh giá nào. Hãy là người đầu tiên!</p>
                            </div>
                          )}
                        </div>
                      </ScrollArea>
                      
                      <div className="pt-4 border-t">
                        {isReviewing ? (
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 justify-center">
                              {[1, 2, 3, 4, 5].map(star => (
                                <Star 
                                  key={star} 
                                  size={24} 
                                  className={`cursor-pointer transition-colors ${star <= newReview.rating ? "fill-yellow-400 text-yellow-400" : "text-slate-300"}`}
                                  onClick={() => setNewReview({...newReview, rating: star})}
                                />
                              ))}
                            </div>
                            <Textarea 
                              placeholder="Chia sẻ trải nghiệm của bạn..." 
                              className="text-sm min-h-[80px]"
                              value={newReview.comment}
                              onChange={(e) => setNewReview({...newReview, comment: e.target.value})}
                            />
                            <div className="flex gap-2">
                              <Button variant="outline" className="flex-1" onClick={() => setIsReviewing(false)}>Hủy</Button>
                              <Button className="flex-1 bg-teal-600" onClick={handleAddReview}>Gửi đánh giá</Button>
                            </div>
                          </div>
                        ) : (
                          <Button className="w-full bg-teal-600 gap-2" onClick={() => {
                            if (!user) {
                              toast.error("Vui lòng đăng nhập để đánh giá");
                              return;
                            }
                            setIsReviewing(true);
                          }}>
                            <Plus size={18} /> Viết đánh giá
                          </Button>
                        )}
                      </div>
                    </TabsContent>
                  </Tabs>
                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
      </main>

      {/* Bottom Navigation (Mobile Style) */}
      <nav className="h-16 bg-white border-t flex items-center justify-around px-4 z-20">
        <Button variant="ghost" className="flex flex-col gap-1 h-auto text-teal-600" onClick={() => setMapCenter([20.8449, 106.6881])}>
          <MapIcon size={20} />
          <span className="text-[10px] font-medium">Bản đồ</span>
        </Button>
        <Button variant="ghost" className="flex flex-col gap-1 h-auto text-slate-400" onClick={() => toast.info("Danh sách quán đang phát triển")}>
          <Utensils size={20} />
          <span className="text-[10px] font-medium">Khám phá</span>
        </Button>
        <Button variant="ghost" className="flex flex-col gap-1 h-auto text-slate-400" onClick={() => toast.info("Tính năng cộng đồng đang phát triển")}>
          <Users size={20} />
          <span className="text-[10px] font-medium">Bạn bè</span>
        </Button>
        <Button variant="ghost" className="flex flex-col gap-1 h-auto text-slate-400" onClick={() => toast.info("Thông báo đang phát triển")}>
          <Badge variant="secondary" className="p-0 w-4 h-4 absolute top-1 right-1/4 flex items-center justify-center text-[8px] bg-red-500 text-white border-none">3</Badge>
          <MessageSquare size={20} />
          <span className="text-[10px] font-medium">Tin nhắn</span>
        </Button>
      </nav>

      {/* Dropdown Menu Components (Inline for simplicity) */}
      <style>{`
        .custom-div-icon {
          background: transparent !important;
          border: none !important;
        }
        .leaflet-popup-content-wrapper {
          border-radius: 12px;
          padding: 0;
        }
        .leaflet-popup-content {
          margin: 8px;
        }
      `}</style>
    </div>
  );
}

// Missing UI components from shadcn that need to be defined or imported correctly
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
