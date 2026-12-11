import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, DoctorConsultContext, OrchidAnalysisResult, OrchidGateResult, OrchidIdentificationResult, OrchidScanPipelineResult, OrchidScanResult, PlantContext, RootAnalysisResult, ScanImageInput, WateringAISuggestion } from './types';

export class MockProvider implements AIProvider {
  public name = 'mock' as const;

  private isRussian(): boolean {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('orchia-language') !== 'en';
    }
    return true;
  }

  async isConfigured(): Promise<boolean> {
    return true;
  }

  async testConnection(): Promise<DiagnosticResult> {
    return {
      success: true,
      provider: 'mock',
      model: 'orchia-mock-v1',
      text: 'ORCHIA_OK',
      latency_ms: 5,
    };
  }

  async testVision(): Promise<DiagnosticResult> {
    const isRu = this.isRussian();
    return {
      success: true,
      provider: 'mock',
      model: 'orchia-mock-vision-v1',
      text: isRu 
        ? 'Mock Vision: обнаружен здоровый экземпляр Phalaenopsis.' 
        : 'Mock Vision: healthy Phalaenopsis specimen verified.',
      latency_ms: 10,
    };
  }

  async chat(messages: ChatMessage[], plantContext?: PlantContext, onChunk?: (chunk: string) => void): Promise<AIProviderResponse<string>> {
    const isRu = this.isRussian();
    const lastMsg = messages[messages.length - 1]?.content.toLowerCase() || '';

    let reply = isRu
      ? `Я ваш персональный AI-ассистент ORCHIA для орхидеи **${plantContext?.name || 'вашего растения'}**. Обеспечьте яркий рассеянный свет и поливайте только тогда, когда веламен корней станет серебристо-серым.`
      : `I am your OrchiLife AI assistant for **${plantContext?.name || 'your orchid'}**. Always ensure bright indirect light and water only when the velamen turns silvery-gray.`;

    if (lastMsg.includes('полить') || lastMsg.includes('water') || lastMsg.includes('полив')) {
      reply = isRu
        ? `**Совет по поливу:** Погрузите внутренний горшок в тёплую мягкую воду на 10-15 минут, затем дайте лишней влаге полностью стечь. Убедитесь, что вода не осталась в точке роста.`
        : `**Watering advice:** Submerge the inner pot in lukewarm water for 10-15 minutes, drain thoroughly, and ensure no moisture sits in the crown.`;
    } else if (lastMsg.includes('желт') || lastMsg.includes('yellow')) {
      reply = isRu
        ? `**Диагностика пожелтения:** Если желтеет нижний лист, это естественное обновление. Если верхние или лист становится мягким, немедленно проверьте корни на предмет перелива.`
        : `**Yellow leaf inspection:** If it is the bottom leaf, it is natural shedding. If top leaves or yellowing is accompanied by mushiness, check roots for overwatering immediately.`;
    }

    onChunk?.(reply);
    return {
      data: reply,
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 15,
    };
  }

  async identifyOrchid(imageBase64: string, mimeType: string, _knowledgeContext?: string): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    const isRu = this.isRussian();
    return {
      data: {
        genus: 'Phalaenopsis',
        species: 'amabilis',
        hybrid: isRu ? 'Лунный гибрид (Moon Hybrid)' : 'Moon Orchid Hybrid',
        confidence: 0.96,
        visual_features: isRu
          ? ['Плотные восковые листья насыщенного зеленого цвета', 'Многоцветковый дугообразный цветонос', 'Развитые воздушные корни']
          : ['Waxy deep green foliage', 'Multi-flowered arching spike', 'Well-developed aerial roots'],
        notes: isRu
          ? ['Идеальная орхидея для дома; цветы держатся до 3 месяцев при влажности 50-70%.']
          : ['Ideal beginner orchid; blooms can last up to 3 months with proper ambient humidity (50-70%).'],
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 20,
    };
  }

  async analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext, _knowledgeContext?: string): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    const isRu = this.isRussian();
    return {
      data: {
        overall_status: 'healthy',
        health_score: 92,
        detected_signs: isRu
          ? ['Отличный тургор листьев', 'Здоровый уровень хлорофилла', 'Чистая листовая пластина без вредителей']
          : ['Robust leaf turgor', 'Vibrant chlorophyll levels', 'Clean foliage free of spider mites'],
        possible_causes: isRu
          ? ['Сбалансированное освещение и правильный цикл полива']
          : ['Balanced light and proper humidity cycle'],
        recommendations: isRu
          ? [
              'Поддерживайте температурный режим 18-24°C с небольшим ночным перепадом для стимуляции цветоносов',
              'Проветривайте помещение без прямого сквозняка',
            ]
          : [
              'Maintain 18-24°C temperature range with slight night drop to stimulate new flower spikes',
              'Aerate room gently without direct draft',
            ],
        risk_level: 'low',
        follow_up_days: 7,
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 25,
    };
  }

  async scanOrchid(imageBase64: string, mimeType: string, _knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanResult>> {
    const isRu = this.isRussian();
    return {
      data: {
        identification: {
          genus: 'Phalaenopsis',
          species: 'amabilis',
          hybrid: isRu ? 'Лунный гибрид (Moon Hybrid)' : 'Moon Orchid Hybrid',
          confidence: 0.96,
          visual_features: isRu
            ? ['Плотные восковые листья насыщенного зеленого цвета', 'Многоцветковый дугообразный цветонос', 'Развитые воздушные корни']
            : ['Waxy deep green foliage', 'Multi-flowered arching spike', 'Well-developed aerial roots'],
          notes: isRu
            ? ['Идеальная орхидея для дома; цветы держатся до 3 месяцев при влажности 50-70%.']
            : ['Ideal beginner orchid; blooms can last up to 3 months with proper ambient humidity (50-70%).'],
        },
        analysis: {
          overall_status: 'healthy',
          health_score: 92,
          detected_signs: isRu
            ? ['Отличный тургор листьев', 'Здоровый уровень хлорофилла', 'Чистая листовая пластина без вредителей']
            : ['Robust leaf turgor', 'Vibrant chlorophyll levels', 'Clean foliage free of spider mites'],
          possible_causes: isRu
            ? ['Сбалансированное освещение и правильный цикл полива']
            : ['Balanced light and proper humidity cycle'],
          recommendations: isRu
            ? [
                'Поддерживайте температурный режим 18-24°C с небольшим ночным перепадом для стимуляции цветоносов',
                'Проветривайте помещение без прямого сквозняка',
              ]
            : [
                'Maintain 18-24°C temperature range with slight night drop to stimulate new flower spikes',
                'Aerate room gently without direct draft',
              ],
          risk_level: 'low',
          follow_up_days: 7,
        },
        color: isRu ? 'белый с фиолетовой губой' : 'white with purple lip',
        flower_characteristics: isRu
          ? ['Многоцветковый дугообразный цветонос', 'Восковые лепестки']
          : ['Multi-flowered arching spike', 'Waxy petals'],
        watering_recommendation: isRu
          ? 'Поливайте, когда корни становятся серебристо-серыми'
          : 'Water when roots turn silvery-gray',
        light_recommendation: isRu ? 'Яркий рассеянный свет' : 'Bright indirect light',
        humidity_recommendation: isRu ? 'Поддерживайте влажность 50-70%' : 'Maintain 50-70% ambient humidity',
        temperature_recommendation: isRu ? '18-24°C с небольшим ночным перепадом' : '18-24°C with slight night drop',
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 25,
    };
  }

  async analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>> {
    const isRu = this.isRussian();
    return {
      data: {
        root_condition: isRu 
          ? 'Активная, упругая корневая система с зелеными растущими кончиками'
          : 'Active, plump green root system with healthy growing tips',
        healthy_root_estimate: 88,
        problematic_root_estimate: 12,
        possible_issues: isRu ? ['Небольшой налет солей на верхних воздушных корнях'] : ['Minor mineral salt crust on upper root velamen'],
        recommendations: isRu ? ['Проливайте субстрат чистой отстоянной или дождевой водой раз в месяц.'] : ['Flush substrate with pure rainwater or reverse osmosis water monthly.'],
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 20,
    };
  }

  async generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>> {
    const isRu = this.isRussian();
    return {
      data: {
        today: isRu ? ['Оцените цвет веламена корней через прозрачные стенки горшка.'] : ['Inspect root velamen color through transparent pot.'],
        next_3_days: isRu ? ['Обильно полейте мягкой водой, если корни стали серебристо-серыми.'] : ['Water thoroughly with lukewarm rainwater if roots are silvery-grey.'],
        next_2_weeks: isRu ? ['Внесите удобрение для орхидей в 1/4 от стандартной дозировки.'] : ['Apply 20-20-20 orchid fertilizer diluted to 1/4 strength weakly weekly.'],
        warnings: isRu ? ['Не опрыскивайте раскрытые лепестки цветов напрямую.'] : ['Do not spray open flower petals directly.'],
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 15,
    };
  }

  async recommendWatering(plantContext: PlantContext, recommendation?: { minIntervalDays: number; maxIntervalDays: number }, _knowledgeContext?: string): Promise<AIProviderResponse<WateringAISuggestion>> {
    const isRu = this.isRussian();
    const min = recommendation?.minIntervalDays ?? 7;
    const max = recommendation?.maxIntervalDays ?? 14;
    const recommended = Math.round((min + max) / 2);
    return {
      data: {
        recommended_interval_days: recommended,
        min_interval_days: min,
        max_interval_days: max,
        confidence: 'medium',
        reason: isRu
          ? 'Mock-оценка на основе вида и условий выращивания.'
          : 'Mock estimate based on species and growing conditions.',
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 10,
    };
  }

  async scanOrchidWithGate(imageBase64: string, mimeType: string = 'image/jpeg', language?: string, _knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>> {
    const isRu = this.isRussian();
    const gate: OrchidGateResult = {
      is_orchid: true,
      confidence: 99,
      reason: isRu
        ? 'На фото — орхидея: характерные цветы с губой и воздушные корни с веламеном.'
        : 'The photo shows an orchid: characteristic flowers with a lip and velamen-covered aerial roots.',
    };
    const scan = await this.scanOrchid(imageBase64, mimeType);
    return {
      data: { gate, scan: scan.data },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 30,
    };
  }

  async scanOrchidWithGateMulti(images: ScanImageInput[], language?: string, consult?: DoctorConsultContext, knowledgeContext?: string): Promise<AIProviderResponse<OrchidScanPipelineResult>> {
    const first = images && images[0];
    return this.scanOrchidWithGate(first?.base64 || '', first?.mimeType || 'image/jpeg', language, knowledgeContext);
  }

}
