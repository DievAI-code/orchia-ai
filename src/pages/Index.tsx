import React, { useState } from 'react';
import { useTranslation } from '@/i18n';
import { aiRouter } from '@/services/ai/aiRouter';
import { OrchidPlant, OrchidCard } from '@/components/OrchidCard';
import { HealthRing } from '@/components/HealthRing';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ChatMessage, OrchidAnalysisResult, OrchidIdentificationResult } from '@/services/ai/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { Link } from 'react-router-dom';
import {
  Home,
  Flower2,
  Sparkles,
  Stethoscope,
  Calendar,
  BookOpen,
  Dna,
  ShoppingBag,
  User,
  Plus,
  Camera,
  Send,
  Droplet,
  ShieldCheck,
  Search,
  Leaf,
  RefreshCw,
  Zap,
  Check,
  Tag,
} from 'lucide-react';

export default function Index() {
  const { t, language } = useTranslation();

  // Navigation
  const [activeTab, setActiveTab] = useState<'home' | 'collection' | 'doctor' | 'chat' | 'care' | 'journal' | 'breeding' | 'marketplace' | 'pricing' | 'profile'>('home');

  // Sample orchids collection with localized initial data and explicit isDemo flag
  const [plants, setPlants] = useState<Array<OrchidPlant & { isDemo?: boolean }>>([
    {
      id: 'demo-1',
      name: 'Luna',
      species: 'Phalaenopsis amabilis',
      variety: 'Harlequin Hybrid',
      health_score: 86,
      health_status: 'healthy',
      bloom_status: 'blooming',
      cover_image: 'https://images.unsplash.com/photo-1525310072745-f49212b5ac6d?q=80&w=800&auto=format&fit=crop',
      next_care: language === 'ru' ? 'Завтра' : 'Tomorrow',
      last_watered: language === 'ru' ? '3 дня назад' : '3 days ago',
      isDemo: true,
    },
    {
      id: 'demo-2',
      name: 'Aurora',
      species: 'Dendrobium nobile',
      variety: 'Stardust Star',
      health_score: 92,
      health_status: 'healthy',
      bloom_status: 'budding',
      cover_image: 'https://images.unsplash.com/photo-1566903430036-3005756741fd?q=80&w=800&auto=format&fit=crop',
      next_care: language === 'ru' ? 'Через 2 дня' : 'In 2 days',
      last_watered: language === 'ru' ? 'Вчера' : 'Yesterday',
      isDemo: true,
    },
    {
      id: 'demo-3',
      name: 'Maya',
      species: 'Cattleya trianae',
      variety: 'Christmas Orchid',
      health_score: 74,
      health_status: 'attention',
      bloom_status: 'resting',
      cover_image: 'https://images.unsplash.com/photo-1588675646184-f5b0b0b0b282?q=80&w=800&auto=format&fit=crop',
      next_care: language === 'ru' ? 'Сегодня (Осмотр корней)' : 'Today (Check roots)',
      last_watered: language === 'ru' ? '6 дней назад' : '6 days ago',
      isDemo: true,
    },
    {
      id: 'demo-4',
      name: 'Velvet',
      species: 'Paphiopedilum insigne',
      variety: 'Lady Slipper',
      health_score: 89,
      health_status: 'healthy',
      bloom_status: 'blooming',
      cover_image: 'https://images.unsplash.com/photo-1508610048659-a06b669e3321?q=80&w=800&auto=format&fit=crop',
      next_care: language === 'ru' ? 'Через 4 дня' : 'In 4 days',
      last_watered: language === 'ru' ? '2 дня назад' : '2 days ago',
      isDemo: true,
    },
  ]);

  const [selectedPlant, setSelectedPlant] = useState<OrchidPlant | null>(plants[0]);

  // AI Doctor State
  const [scanImage, setScanImage] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState<OrchidAnalysisResult | null>(null);
  const [idResult, setIdResult] = useState<OrchidIdentificationResult | null>(null);

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      role: 'assistant',
      content: t('chat.welcome'),
      timestamp: new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Handle Photo Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setScanImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Run AI Doctor Analysis
  const handleAnalyzeOrchid = async () => {
    if (!scanImage) {
      showError(t('doctor.uploadPrompt'));
      return;
    }
    setScanLoading(true);
    const toastId = showLoading(t('doctor.analyzing'));
    try {
      const [analysisRes, idRes] = await Promise.all([
        aiRouter.analyzeOrchid(scanImage, 'image/jpeg', undefined, language),
        aiRouter.identifyOrchid(scanImage, 'image/jpeg', language),
      ]);
      setScanResult(analysisRes.data);
      setIdResult(idRes.data);
      dismissToast(toastId);
      showSuccess(t('doctor.scanSuccess', { score: analysisRes.data.health_score }));
    } catch (err: any) {
      dismissToast(toastId);
      showError(err.message || t('error.analysis'));
    } finally {
      setScanLoading(false);
    }
  };

  // Send Chat Message
  const handleSendMessage = async (customPrompt?: string) => {
    const text = customPrompt || chatInput;
    if (!text.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
    };

    const newMsgs = [...messages, userMsg];
    setMessages(newMsgs);
    setChatInput('');
    setChatLoading(true);

    try {
      const response = await aiRouter.chat(
        newMsgs,
        {
          name: selectedPlant?.name || 'Luna',
          species: selectedPlant?.species || 'Phalaenopsis amabilis',
          health_status: selectedPlant?.health_status || 'healthy',
          health_score: selectedPlant?.health_score || 86,
        },
        language
      );

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response.data,
          timestamp: new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      showError(err.message || t('error.answer'));
    } finally {
      setChatLoading(false);
    }
  };

  const navItems = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'collection', label: t('nav.collection'), icon: Flower2 },
    { id: 'doctor', label: t('nav.doctor'), icon: Stethoscope, badge: 'AI' },
    { id: 'chat', label: t('nav.chat'), icon: Sparkles },
    { id: 'care', label: t('nav.care'), icon: Calendar },
    { id: 'journal', label: t('nav.journal'), icon: BookOpen },
    { id: 'breeding', label: t('nav.breeding'), icon: Dna, badge: t('common.new') },
    { id: 'marketplace', label: t('nav.marketplace'), icon: ShoppingBag },
    { id: 'pricing', label: t('nav.pricing'), icon: Zap },
    { id: 'profile', label: t('nav.profile'), icon: User },
  ];

  const quickChatPrompts = [
    t('chat.prompt1'),
    t('chat.prompt2'),
    t('chat.prompt3'),
    t('chat.prompt4'),
    t('chat.prompt5'),
  ];

  const filteredPlants = plants.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.species.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-orchia-bg dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row antialiased">
      
      {/* Background Soft Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-orchia-turquoise/15 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -left-32 w-96 h-96 bg-orchia-pink/15 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-orchia-lilac/15 rounded-full blur-3xl" />
      </div>

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex flex-col w-64 lg:w-72 bg-white/90 dark:bg-slate-900/90 border-r border-slate-200/70 dark:border-slate-800 p-6 z-20 backdrop-blur-xl shrink-0 h-screen sticky top-0 justify-between">
        <div className="space-y-6">
          {/* Brand Logo & Language Switcher */}
          <div className="flex items-center justify-between px-2 pt-1">
            <OrchiaLogo size="md" />
            <LanguageSwitcher />
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as any)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-orchia-soft text-orchia-violet dark:text-white font-semibold shadow-sm border border-orchia-turquoise/20'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/60 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-orchia-turquoise' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orchia-gradient text-white shadow-xs">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-3 pt-6 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3 bg-gradient-to-br from-orchia-soft-pink/30 to-orchia-soft/30 rounded-2xl border border-orchia-pink/20 text-xs space-y-2">
            <div className="flex items-center gap-2 text-orchia-violet dark:text-white font-bold">
              <Sparkles className="w-3.5 h-3.5 text-orchia-pink" />
              <span>ORCHIA Pro</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-tight">
              {t('pricing.subtitle')}
            </p>
            <Button
              size="sm"
              onClick={() => setActiveTab('pricing')}
              className="w-full orchia-gradient-btn text-xs font-semibold rounded-xl py-1 h-7"
            >
              {t('pricing.upgradeBtn')}
            </Button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 px-2">
            <Link to="/admin/ai-diagnostics" className="hover:text-orchia-purple transition-colors flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> {t('nav.diagnostics')}
            </Link>
            <span>v2.5.0</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-h-screen pb-24 md:pb-8 z-10 overflow-y-auto">
        <div className="max-w-6xl mx-auto p-4 sm:p-6 md:p-10 space-y-8">
          
          {/* Top Mobile Bar */}
          <div className="md:hidden flex items-center justify-between py-2 border-b border-slate-200/60 dark:border-slate-800">
            <OrchiaLogo size="sm" />
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <Button
                size="sm"
                onClick={() => setActiveTab('doctor')}
                className="orchia-gradient-btn rounded-full text-xs font-semibold px-3 h-8 flex items-center gap-1"
              >
                <Camera className="w-3.5 h-3.5" /> {t('home.scanOrchid')}
              </Button>
            </div>
          </div>

          {/* ========================================================
              TAB 1: HOME DASHBOARD
             ======================================================== */}
          {activeTab === 'home' && (
            <div className="space-y-8 animate-in fade-in-50 duration-300">
              
              {/* Hero Banner */}
              <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-orchia-soft-aqua/40 via-orchia-soft-pink/30 to-orchia-lilac/30 border border-white/60 dark:border-slate-800 p-6 sm:p-8 shadow-orchia-card">
                <div className="max-w-xl space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/80 text-orchia-violet dark:text-white text-xs font-medium backdrop-blur-md border border-orchia-pink/20">
                    <Sparkles className="w-3.5 h-3.5 text-orchia-pink" />
                    <span>{t('app.slogan')}</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-orchia-violet dark:text-white">
                    {t('home.greeting')}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-normal leading-relaxed">
                    {t('home.heroDesc')}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <Button
                      onClick={() => setActiveTab('doctor')}
                      className="orchia-gradient-btn rounded-2xl px-6 font-semibold shadow-orchia text-sm h-11"
                    >
                      <Camera className="w-4 h-4 mr-2" /> {t('home.scanOrchid')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setActiveTab('collection')}
                      className="rounded-2xl border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 hover:bg-white text-slate-700 dark:text-slate-200 text-sm h-11 px-5"
                    >
                      {t('home.viewCollection')} ({plants.length})
                    </Button>
                  </div>
                </div>

                <div className="hidden lg:block absolute -right-6 -bottom-10 w-72 h-72 pointer-events-none opacity-90">
                  <img
                    src="https://images.unsplash.com/photo-1525310072745-f49212b5ac6d?q=80&w=600&auto=format&fit=crop"
                    alt="Orchid visual"
                    className="w-full h-full object-cover rounded-full shadow-2xl border-4 border-white dark:border-slate-800 transform rotate-6"
                  />
                </div>
              </div>

              {/* Big Featured AI Doctor Card */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Main Scan Banner */}
                <div className="lg:col-span-2 relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-orchia-card flex flex-col justify-between overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-orchia-turquoise/10 rounded-full blur-2xl pointer-events-none" />
                  
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2.5 rounded-2xl bg-orchia-soft text-orchia-turquoise">
                          <Stethoscope className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-lg font-bold text-orchia-violet dark:text-white">{t('home.doctorBannerTitle')}</h2>
                          <p className="text-xs text-slate-400">{t('home.doctorBannerSub')}</p>
                        </div>
                      </div>
                      <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-xs">
                        {t('home.instantScanBadge')}
                      </Badge>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 font-light leading-relaxed max-w-lg">
                      {t('home.doctorBannerDesc')}
                    </p>
                  </div>

                  <div className="pt-6 flex items-center gap-4">
                    <Button
                      onClick={() => setActiveTab('doctor')}
                      className="orchia-gradient-btn rounded-2xl px-6 text-sm font-semibold h-11"
                    >
                      <Camera className="w-4 h-4 mr-2" /> {t('home.startHealthCheck')}
                    </Button>
                    <span className="text-xs text-slate-400">{t('home.recognizedSpecies')}</span>
                  </div>
                </div>

                {/* Health Score Glance */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-orchia-card flex flex-col items-center justify-center text-center space-y-4">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('home.collectionHealth')}</span>
                  <HealthRing score={86} size={130} strokeWidth={9} label={t('home.flourishing')} />
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-orchia-violet dark:text-white">{t('home.collectionGood')}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.collectionSummary', { healthy: 3, attention: 1 })}</p>
                  </div>
                </div>

              </div>

              {/* Today Care Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Droplet className="w-5 h-5 text-orchia-turquoise" />
                    <h3 className="text-lg font-bold text-orchia-violet dark:text-white">{t('home.todayCare')}</h3>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => setActiveTab('care')}
                    className="text-xs font-semibold text-orchia-purple hover:text-orchia-pink"
                  >
                    {t('home.viewAllTasks')} →
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 text-cyan-600">
                      <Droplet className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <strong className="block text-slate-800 dark:text-slate-100 font-semibold">{t('care.waterLunaTitle')}</strong>
                      <span className="text-slate-400">{t('care.waterLunaDesc')}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600">
                      <Search className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <strong className="block text-slate-800 dark:text-slate-100 font-semibold">{t('care.inspectMayaTitle')}</strong>
                      <span className="text-slate-400">{t('care.inspectMayaDesc')}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600">
                      <Leaf className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <strong className="block text-slate-800 dark:text-slate-100 font-semibold">{t('care.fertilizeAuroraTitle')}</strong>
                      <span className="text-slate-400">{t('care.fertilizeAuroraDesc')}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-pink-50 dark:bg-pink-950/40 text-pink-600">
                      <Flower2 className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <strong className="block text-slate-800 dark:text-slate-100 font-semibold">{t('care.stakeLunaTitle')}</strong>
                      <span className="text-slate-400">{t('care.stakeLunaDesc')}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* My Collection Preview Grid */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flower2 className="w-5 h-5 text-orchia-pink" />
                    <h3 className="text-lg font-bold text-orchia-violet dark:text-white">{t('home.featuredOrchids')}</h3>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => setActiveTab('collection')}
                    className="text-xs font-semibold text-orchia-purple hover:text-orchia-pink"
                  >
                    {t('common.viewAll')} ({plants.length}) →
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {plants.map((plant) => (
                    <OrchidCard
                      key={plant.id}
                      plant={plant}
                      onSelect={(p) => {
                        setSelectedPlant(p);
                        setActiveTab('collection');
                      }}
                      onScan={(p) => {
                        setSelectedPlant(p);
                        setActiveTab('doctor');
                      }}
                    />
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* ========================================================
              TAB 2: MY COLLECTION
             ======================================================== */}
          {activeTab === 'collection' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              
              {/* Header Bar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white">
                      {t('collection.title')}
                    </h1>
                    <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
                      {t('common.demoData')}
                    </Badge>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {t('collection.subtitle', { count: plants.length })}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    onClick={() => {
                      const newName = prompt(t('collection.addPrompt'), 'Starlight');
                      if (newName) {
                        const newPlant: OrchidPlant & { isDemo?: boolean } = {
                          id: Date.now().toString(),
                          name: newName,
                          species: 'Phalaenopsis bellina',
                          variety: 'Fragrant Orchid',
                          health_score: 95,
                          health_status: 'healthy',
                          bloom_status: 'budding',
                          cover_image: 'https://images.unsplash.com/photo-1566903430036-3005756741fd?q=80&w=800&auto=format&fit=crop',
                          next_care: language === 'ru' ? 'Завтра' : 'Tomorrow',
                          last_watered: language === 'ru' ? 'Сегодня' : 'Today',
                          isDemo: false,
                        };
                        setPlants([newPlant, ...plants]);
                        showSuccess(t('collection.addedSuccess', { name: newName }));
                      }
                    }}
                    variant="outline"
                    className="rounded-2xl border-slate-300 dark:border-slate-700 text-xs font-semibold h-10 px-4"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> {t('collection.addOrchid')}
                  </Button>
                  <Button
                    onClick={() => setActiveTab('doctor')}
                    className="orchia-gradient-btn rounded-2xl text-xs font-semibold h-10 px-5 shadow-orchia"
                  >
                    <Camera className="w-4 h-4 mr-1.5" /> {t('collection.scanOrchid')}
                  </Button>
                </div>
              </div>

              {/* Search filter bar */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder={t('collection.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-sm h-11"
                />
              </div>

              {/* Plant Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredPlants.map((plant) => (
                  <OrchidCard
                    key={plant.id}
                    plant={plant}
                    onSelect={(p) => setSelectedPlant(p)}
                    onScan={(p) => {
                      setSelectedPlant(p);
                      setActiveTab('doctor');
                    }}
                  />
                ))}
              </div>

              {/* Selected Plant Detail Drawer */}
              {selectedPlant && (
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card space-y-6 mt-8">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-4">
                      <img
                        src={selectedPlant.cover_image}
                        alt={selectedPlant.name}
                        className="w-16 h-16 rounded-2xl object-cover shadow-sm border"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl font-bold text-orchia-violet dark:text-white">{selectedPlant.name}</h2>
                          <Badge className="bg-orchia-soft text-teal-700 text-[10px]">{t(`bloom.${selectedPlant.bloom_status}`)}</Badge>
                        </div>
                        <p className="text-xs text-slate-500 italic">{selectedPlant.species}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Button
                        size="sm"
                        onClick={() => setActiveTab('doctor')}
                        className="orchia-gradient-btn rounded-xl text-xs font-semibold"
                      >
                        <Sparkles className="w-3.5 h-3.5 mr-1.5" /> {t('collection.diagnose', { name: selectedPlant.name })}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          showSuccess(t('collection.waterSuccess', { name: selectedPlant.name }));
                        }}
                        className="rounded-xl text-xs font-semibold"
                      >
                        <Droplet className="w-3.5 h-3.5 mr-1.5 text-cyan-500" /> {t('collection.logWater')}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                      <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.healthIndex')}</span>
                      <strong className="text-lg text-orchia-violet dark:text-white font-bold">{selectedPlant.health_score}%</strong>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                      <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.lastWatered')}</span>
                      <strong className="text-sm text-slate-700 dark:text-slate-200 font-semibold">{selectedPlant.last_watered}</strong>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                      <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.nextCare')}</span>
                      <strong className="text-sm text-slate-700 dark:text-slate-200 font-semibold">{selectedPlant.next_care}</strong>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                      <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.foliageStatus')}</span>
                      <strong className="text-sm text-emerald-600 font-semibold capitalize">{t(`status.${selectedPlant.health_status}`)}</strong>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ========================================================
              TAB 3: AI DOCTOR (DIAGNOSIS SCANNER)
             ======================================================== */}
          {activeTab === 'doctor' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Stethoscope className="w-7 h-7 text-orchia-turquoise" />
                  {t('doctor.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('doctor.subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                
                {/* Upload Card */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-orchia-card space-y-6">
                  
                  <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-3xl p-8 text-center hover:border-orchia-turquoise transition-colors bg-slate-50/50 dark:bg-slate-900/50">
                    {scanImage ? (
                      <div className="space-y-4">
                        <img
                          src={scanImage}
                          alt="Orchid Diagnostic preview"
                          className="max-h-72 mx-auto rounded-2xl shadow-md object-cover border"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setScanImage(null);
                            setScanResult(null);
                            setIdResult(null);
                          }}
                          className="rounded-xl text-xs"
                        >
                          {t('doctor.changePhoto')}
                        </Button>
                      </div>
                    ) : (
                      <label className="cursor-pointer space-y-4 block">
                        <div className="p-4 bg-orchia-soft text-orchia-turquoise rounded-3xl w-16 h-16 mx-auto flex items-center justify-center shadow-sm">
                          <Camera className="w-8 h-8" />
                        </div>
                        <div>
                          <strong className="block text-base font-bold text-orchia-violet dark:text-white">
                            {t('doctor.dropzoneTitle')}
                          </strong>
                          <p className="text-xs text-slate-400 mt-1">
                            {t('doctor.dropzoneSub')}
                          </p>
                        </div>
                        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                      </label>
                    )}
                  </div>

                  <Button
                    onClick={handleAnalyzeOrchid}
                    disabled={!scanImage || scanLoading}
                    className="w-full orchia-gradient-btn rounded-2xl py-6 font-bold text-base shadow-orchia"
                  >
                    {scanLoading ? (
                      <span className="flex items-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        {t('doctor.analyzing')}
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        {t('doctor.analyzeBtn')}
                      </span>
                    )}
                  </Button>
                </div>

                {/* Results Card */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-orchia-card space-y-6">
                  {scanResult || idResult ? (
                    <div className="space-y-6">
                      
                      {/* Botanical Specimen Identification */}
                      {idResult && (
                        <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
                          <span className="text-[11px] font-bold text-orchia-turquoise uppercase tracking-wider">
                            {t('doctor.botanicalSpecimen')}
                          </span>
                          <h3 className="text-xl font-extrabold text-orchia-violet dark:text-white">
                            {idResult.genus} {idResult.species} <span className="text-sm font-normal text-slate-500">({idResult.hybrid})</span>
                          </h3>
                          <div className="text-xs text-slate-500">{t('doctor.confidence', { percent: (idResult.confidence * 100).toFixed(0) })}</div>
                        </div>
                      )}

                      {/* Health Score Overview */}
                      {scanResult && (
                        <div className="space-y-6">
                          <div className="flex items-center justify-between">
                            <div className="space-y-1">
                              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t('doctor.assessment')}</span>
                              <h4 className="text-lg font-bold capitalize text-slate-800 dark:text-slate-100">
                                {scanResult.overall_status === 'healthy' ? t('doctor.healthyAndRobust') : t('status.attention')}
                              </h4>
                            </div>
                            <HealthRing score={scanResult.health_score} size={90} strokeWidth={7} showLabel={false} />
                          </div>

                          {/* Observed signs */}
                          <div className="space-y-2">
                            <strong className="text-xs font-bold text-slate-700 dark:text-slate-300 block uppercase">{t('doctor.detectedSigns')}</strong>
                            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                              {scanResult.detected_signs.map((sign, idx) => (
                                <li key={idx} className="flex items-center gap-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-orchia-turquoise" />
                                  {sign}
                                </li>
                              ))}
                            </ul>
                          </div>

                          {/* Actionable Recommendations */}
                          <div className="p-4 rounded-2xl bg-orchia-soft/40 border border-orchia-turquoise/20 space-y-2">
                            <strong className="text-xs font-bold text-orchia-violet dark:text-white block flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-orchia-purple" />
                              {t('doctor.expertCarePlan')}
                            </strong>
                            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                              {scanResult.recommendations.map((rec, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="text-orchia-turquoise font-bold">✓</span>
                                  {rec}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="text-[11px] text-slate-400">
                            {t('doctor.followUpDays', { days: scanResult.follow_up_days || 7 })}
                          </div>
                        </div>
                      )}

                    </div>
                  ) : (
                    <div className="h-72 flex flex-col items-center justify-center text-center text-slate-400 space-y-3">
                      <div className="p-4 rounded-full bg-slate-50 dark:bg-slate-800 text-slate-300">
                        <Flower2 className="w-10 h-10" />
                      </div>
                      <p className="text-sm font-medium">{t('doctor.emptyTitle')}</p>
                      <p className="text-xs text-slate-500 max-w-xs">
                        {t('doctor.emptyDesc')}
                      </p>
                    </div>
                  )}
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 4: ORCHID AI CHAT
             ======================================================== */}
          {activeTab === 'chat' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Sparkles className="w-7 h-7 text-orchia-pink" />
                  {t('chat.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('chat.subtitle')}
                </p>
              </div>

              {/* Quick Prompts */}
              <div className="flex flex-wrap gap-2">
                {quickChatPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendMessage(prompt)}
                    className="text-xs px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-orchia-turquoise hover:text-orchia-violet transition-all shadow-xs"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Chat Container */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-orchia-card space-y-4">
                
                <div className="h-96 overflow-y-auto space-y-4 pr-2">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-3xl p-4 text-sm leading-relaxed ${
                          m.role === 'user'
                            ? 'orchia-gradient-btn text-white rounded-br-none shadow-orchia'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 rounded-bl-none border border-slate-200/70 dark:border-slate-700'
                        }`}
                      >
                        <p className="whitespace-pre-line">{m.content}</p>
                        <span className="text-[10px] opacity-70 block text-right mt-1.5">{m.timestamp}</span>
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-2xl text-xs flex items-center gap-2 text-slate-500">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-orchia-purple" />
                        {t('chat.thinking')}
                      </div>
                    </div>
                  )}
                </div>

                <Separator className="dark:bg-slate-800" />

                {/* Input Area */}
                <div className="flex gap-2">
                  <Input
                    placeholder={t('chat.placeholder')}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 h-12 text-sm"
                  />
                  <Button
                    onClick={() => handleSendMessage()}
                    disabled={chatLoading || !chatInput.trim()}
                    className="orchia-gradient-btn rounded-2xl h-12 px-6 shadow-orchia font-bold"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 5: CARE SCHEDULE
             ======================================================== */}
          {activeTab === 'care' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Calendar className="w-7 h-7 text-orchia-turquoise" />
                  {t('care.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('care.subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                {/* Today */}
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4 shadow-orchia-card">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-orchia-violet dark:text-white">{t('care.today')}</h3>
                    <Badge className="bg-orchia-soft text-teal-700 text-[10px]">{t('care.tasksCount', { count: 2 })}</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-cyan-50 dark:bg-cyan-950/30 rounded-2xl border border-cyan-500/20 text-xs space-y-1">
                      <strong className="block font-semibold text-cyan-900 dark:text-cyan-200">{t('care.waterLunaTitle')}</strong>
                      <p className="text-slate-600 dark:text-slate-400">{t('care.waterLunaDesc')}</p>
                    </div>
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-500/20 text-xs space-y-1">
                      <strong className="block font-semibold text-amber-900 dark:text-amber-200">{t('care.inspectMayaTitle')}</strong>
                      <p className="text-slate-600 dark:text-slate-400">{t('care.inspectMayaDesc')}</p>
                    </div>
                  </div>
                </div>

                {/* This Week */}
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4 shadow-orchia-card">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-orchia-violet dark:text-white">{t('care.next3Days')}</h3>
                    <Badge variant="outline" className="text-[10px]">{t('care.tasksCount', { count: 1 })}</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-purple-50 dark:bg-purple-950/30 rounded-2xl border border-purple-500/20 text-xs space-y-1">
                      <strong className="block font-semibold text-purple-900 dark:text-purple-200">{t('care.fertilizeAuroraTitle')}</strong>
                      <p className="text-slate-600 dark:text-slate-400">{t('care.fertilizeAuroraDesc')}</p>
                    </div>
                  </div>
                </div>

                {/* Upcoming */}
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4 shadow-orchia-card">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-orchia-violet dark:text-white">{t('care.next2Weeks')}</h3>
                    <Badge variant="outline" className="text-[10px]">{t('common.done')}</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl text-xs space-y-1">
                      <strong className="block font-semibold text-slate-800 dark:text-slate-200">{t('care.stakeLunaTitle')}</strong>
                      <p className="text-slate-500">{t('care.stakeLunaDesc')}</p>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 6: JOURNAL
             ======================================================== */}
          {activeTab === 'journal' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <BookOpen className="w-7 h-7 text-orchia-pink" />
                  {t('journal.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('journal.subtitle')}
                </p>
              </div>

              <div className="relative pl-6 border-l-2 border-orchia-soft space-y-6">
                
                <div className="relative space-y-2">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-orchia-turquoise border-2 border-white dark:border-slate-900 shadow-sm" />
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{t('journal.today')}</span>
                      <Badge className="bg-orchia-soft text-teal-700 text-[10px]">{t('journal.aiScanBadge')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-orchia-violet dark:text-white mt-1">{t('journal.lunaScoreTitle')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t('journal.lunaScoreDesc')}</p>
                  </div>
                </div>

                <div className="relative space-y-2">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-orchia-pink border-2 border-white dark:border-slate-900 shadow-sm" />
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{t('journal.daysAgo3')}</span>
                      <Badge variant="outline" className="text-[10px]">{t('journal.hydrationBadge')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-orchia-violet dark:text-white mt-1">{t('journal.wateredTitle')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t('journal.wateredDesc')}</p>
                  </div>
                </div>

                <div className="relative space-y-2">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-orchia-lilac border-2 border-white dark:border-slate-900 shadow-sm" />
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{t('journal.daysAgo12')}</span>
                      <Badge variant="outline" className="text-[10px]">{t('journal.repotBadge')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-orchia-violet dark:text-white mt-1">{t('journal.repotTitle')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t('journal.repotDesc')}</p>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 7: BREEDING LAB
             ======================================================== */}
          {activeTab === 'breeding' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Dna className="w-7 h-7 text-orchia-purple" />
                  {t('breeding.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('breeding.subtitle')}
                </p>
              </div>

              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card text-center space-y-6">
                <div className="max-w-md mx-auto space-y-3">
                  <div className="p-4 bg-orchia-soft text-orchia-purple rounded-3xl w-16 h-16 mx-auto flex items-center justify-center">
                    <Dna className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-bold text-orchia-violet dark:text-white">{t('breeding.engineTitle')}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {t('breeding.engineDesc')}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border text-xs text-left">
                    <span className="text-slate-400 font-semibold uppercase block text-[10px]">{t('breeding.mother')}</span>
                    <strong className="text-sm text-slate-800 dark:text-slate-100 font-bold block mt-1">Luna (Harlequin)</strong>
                    <span className="text-slate-500">{t('breeding.motherDesc')}</span>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border text-xs text-left">
                    <span className="text-slate-400 font-semibold uppercase block text-[10px]">{t('breeding.father')}</span>
                    <strong className="text-sm text-slate-800 dark:text-slate-100 font-bold block mt-1">Aurora (Stardust)</strong>
                    <span className="text-slate-500">{t('breeding.fatherDesc')}</span>
                  </div>
                </div>

                <Button
                  onClick={() => showSuccess(t('breeding.previewGenerated'))}
                  className="orchia-gradient-btn rounded-2xl px-8 font-bold text-sm h-11 shadow-orchia"
                >
                  <Sparkles className="w-4 h-4 mr-2" /> {t('breeding.predictBtn')}
                </Button>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 8: MARKETPLACE
             ======================================================== */}
          {activeTab === 'marketplace' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <ShoppingBag className="w-7 h-7 text-orchia-turquoise" />
                  {t('marketplace.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('marketplace.subtitle')}
                </p>
              </div>

              <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card text-center space-y-4">
                <div className="p-4 bg-orchia-soft text-orchia-turquoise rounded-3xl w-16 h-16 mx-auto flex items-center justify-center">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-orchia-violet dark:text-white">{t('marketplace.curatedTitle')}</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {t('marketplace.curatedDesc')}
                </p>
                <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-xs px-3 py-1">
                  {t('marketplace.badge')}
                </Badge>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 9: PRO PRICING PLANS
             ======================================================== */}
          {activeTab === 'pricing' && (
            <div className="space-y-8 animate-in fade-in-50 duration-300">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <Badge className="bg-orchia-gradient text-white text-xs px-3 py-1">{t('pricing.badge')}</Badge>
                <h1 className="text-3xl sm:text-4xl font-extrabold text-orchia-violet dark:text-white">
                  {t('pricing.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  {t('pricing.subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
                
                {/* Free Tier */}
                <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card space-y-6 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">{t('pricing.freeTitle')}</h3>
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2 block">{t('pricing.freePrice')}</span>
                      <p className="text-xs text-slate-400">{t('pricing.freeDesc')}</p>
                    </div>

                    <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-500" /> {t('pricing.freeF1')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-500" /> {t('pricing.freeF2')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-500" /> {t('pricing.freeF3')}
                      </li>
                    </ul>
                  </div>

                  <Button variant="outline" className="w-full rounded-2xl h-11 text-xs font-semibold">
                    {t('pricing.currentPlan')}
                  </Button>
                </div>

                {/* Pro Tier */}
                <div className="relative p-8 bg-white dark:bg-slate-900 border-2 border-orchia-purple rounded-3xl shadow-orchia-glow space-y-6 flex flex-col justify-between">
                  <div className="absolute -top-3 right-6">
                    <span className="bg-orchia-gradient text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-sm uppercase tracking-wider">
                      {t('common.mostPopular')}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xl font-bold text-orchia-purple">{t('pricing.proTitle')}</h3>
                      <div className="flex items-baseline gap-1 mt-2">
                        <span className="text-3xl font-extrabold text-orchia-violet dark:text-white">{t('pricing.proPrice')}</span>
                        <span className="text-xs text-slate-400">{t('pricing.proPeriod')}</span>
                      </div>
                      <p className="text-xs text-slate-500">{t('pricing.proYearly')}</p>
                    </div>

                    <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF1')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF2')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF3')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF4')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF5')}
                      </li>
                    </ul>
                  </div>

                  <Button
                    onClick={() => showSuccess(t('pricing.subscribedSuccess'))}
                    className="w-full orchia-gradient-btn rounded-2xl h-11 text-xs font-bold shadow-orchia"
                  >
                    {t('pricing.upgradeBtn')}
                  </Button>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 10: USER PROFILE
             ======================================================== */}
          {activeTab === 'profile' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <User className="w-7 h-7 text-orchia-turquoise" />
                  {t('profile.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('profile.subtitle')}
                </p>
              </div>

              <div className="p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card space-y-6 max-w-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-orchia-gradient flex items-center justify-center text-white text-xl font-bold shadow-orchia">
                    OA
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-orchia-violet dark:text-white">{t('profile.userName')}</h3>
                    <p className="text-xs text-slate-400">{t('profile.userEmail')}</p>
                  </div>
                </div>

                <Separator className="dark:bg-slate-800" />

                {/* Language Switcher in Profile */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold">{t('profile.language')}</span>
                  <LanguageSwitcher variant="select" />
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">{t('profile.registeredPlants')}</span>
                    <strong className="font-semibold">{t('profile.plantsCount', { count: plants.length })}</strong>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">{t('profile.aiCore')}</span>
                    <strong className="font-semibold text-emerald-600">{t('profile.aiCoreValue')}</strong>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-500">{t('profile.systemDiagnostics')}</span>
                    <Link to="/admin/ai-diagnostics" className="text-orchia-purple hover:underline font-semibold">
                      {t('profile.openConsole')}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200/80 dark:border-slate-800 px-4 py-2 z-50 backdrop-blur-lg flex items-center justify-around">
        <button
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center gap-1 text-[10px] ${activeTab === 'home' ? 'text-orchia-turquoise font-bold' : 'text-slate-400'}`}
        >
          <Home className="w-5 h-5" />
          <span>{t('nav.home')}</span>
        </button>

        <button
          onClick={() => setActiveTab('collection')}
          className={`flex flex-col items-center gap-1 text-[10px] ${activeTab === 'collection' ? 'text-orchia-turquoise font-bold' : 'text-slate-400'}`}
        >
          <Flower2 className="w-5 h-5" />
          <span>{t('nav.collection')}</span>
        </button>

        {/* Center Floating AI Scan FAB */}
        <button
          onClick={() => setActiveTab('doctor')}
          className="relative -top-5 p-3.5 rounded-full bg-orchia-gradient text-white shadow-orchia-glow flex items-center justify-center transition-transform active:scale-95"
        >
          <Camera className="w-6 h-6" />
        </button>

        <button
          onClick={() => setActiveTab('chat')}
          className={`flex flex-col items-center gap-1 text-[10px] ${activeTab === 'chat' ? 'text-orchia-pink font-bold' : 'text-slate-400'}`}
        >
          <Sparkles className="w-5 h-5" />
          <span>{t('nav.chat')}</span>
        </button>

        <button
          onClick={() => setActiveTab('care')}
          className={`flex flex-col items-center gap-1 text-[10px] ${activeTab === 'care' ? 'text-orchia-purple font-bold' : 'text-slate-400'}`}
        >
          <Calendar className="w-5 h-5" />
          <span>{t('nav.care')}</span>
        </button>
      </div>

    </div>
  );
}