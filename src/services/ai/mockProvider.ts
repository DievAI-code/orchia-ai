import { AIProvider, AIProviderResponse, CarePlanResult, ChatMessage, DiagnosticResult, OrchidAnalysisResult, OrchidIdentificationResult, PlantContext, RootAnalysisResult } from './types';

export class MockProvider implements AIProvider {
  public name: 'mock' = 'mock';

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
    return {
      success: true,
      provider: 'mock',
      model: 'orchia-mock-vision-v1',
      text: 'Mock Vision verified: healthy Phalaenopsis specimen.',
      latency_ms: 10,
    };
  }

  async chat(messages: ChatMessage[], plantContext?: PlantContext): Promise<AIProviderResponse<string>> {
    const lastMsg = messages[messages.length - 1]?.content.toLowerCase() || '';
    let reply = `I am your ORCHIA AI assistant for **${plantContext?.name || 'your orchid'}**. Always ensure bright indirect light and water only when the velamen turns silvery-gray.`;
    if (lastMsg.includes('water')) {
      reply = `**Watering advice:** Submerge the inner pot in lukewarm water for 10-15 minutes, drain thoroughly, and ensure no moisture sits in the crown.`;
    } else if (lastMsg.includes('yellow')) {
      reply = `**Yellow leaf inspection:** If it is the bottom leaf, it is natural shedding. If top leaves or yellowing is accompanied by mushiness, check roots for overwatering immediately.`;
    }
    return {
      data: reply,
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 15,
    };
  }

  async identifyOrchid(imageBase64: string, mimeType: string): Promise<AIProviderResponse<OrchidIdentificationResult>> {
    return {
      data: {
        genus: 'Phalaenopsis',
        species: 'amabilis',
        hybrid: 'Moon Orchid Hybrid',
        confidence: 0.96,
        visual_features: ['Waxy deep green foliage', 'Multi-flowered arching spike', 'Well-developed aerial roots'],
        notes: ['Ideal beginner orchid; blooms can last up to 3 months with proper ambient humidity (50-70%).'],
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 20,
    };
  }

  async analyzeOrchid(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<OrchidAnalysisResult>> {
    return {
      data: {
        overall_status: 'healthy',
        health_score: 92,
        detected_signs: ['Robust leaf turgor', 'Vibrant chlorophyll levels', 'Clean foliage free of spider mites'],
        possible_causes: ['Balanced light and proper humidity cycle'],
        recommendations: [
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

  async analyzeRoots(imageBase64: string, mimeType: string, plantContext?: PlantContext): Promise<AIProviderResponse<RootAnalysisResult>> {
    return {
      data: {
        root_condition: 'Active, plump green root system with healthy growing tips',
        healthy_root_estimate: 88,
        problematic_root_estimate: 12,
        possible_issues: ['Minor mineral salt crust on upper root velamen'],
        recommendations: ['Flush substrate with pure rainwater or reverse osmosis water monthly.'],
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 20,
    };
  }

  async generateCarePlan(plantContext: PlantContext): Promise<AIProviderResponse<CarePlanResult>> {
    return {
      data: {
        today: ['Inspect root velamen color through transparent pot.'],
        next_3_days: ['Water thoroughly with lukewarm rainwater if roots are silvery-grey.'],
        next_2_weeks: ['Apply 20-20-20 orchid fertilizer diluted to 1/4 strength weakly weekly.'],
        warnings: ['Do not spray open flower petals directly.'],
      },
      provider: 'mock',
      model: 'orchia-mock-v1',
      latency_ms: 15,
    };
  }
}