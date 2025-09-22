import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/print-charts.css';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  PieChart, Pie, Cell, ResponsiveContainer, LineChart, Line, ReferenceLine
} from 'recharts';
import { format, subMonths, subDays, parseISO, startOfMonth, endOfMonth, eachMonthOfInterval } from 'date-fns';
import { fr } from 'date-fns/locale';
import { 
  ArrowLeft, 
  Beaker,
  Award,
  Activity,
  Clock,
  RefreshCw,
  Filter,
  Printer
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import Header from '@/components/Header';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

interface Sample {
  id: string;
  number: string;
  product: string;
  brand: string | null;
  site: string | null;
  status: string;
  created_at: string;
  fabrication: string;
  ajDlc: string | null;
  ph: string | null;
  aspect: string;
  smell: string;
  taste: string;
  texture: string;
  acidity: string | null;
  of_value: string | null;
  enterobacteria: string | null;
  yeast_mold: string | null;
  lab_comment: string | null;
  assigned_to: string | null;
  modified_at: string;
  resultat?: string | null;
  form_id?: string | null;
}

interface DashboardStats {
  totalSamples: number;
  conformityRate: number;
  analysisInProgress: number;
  waitingReading: number;
  samplesWithResult: number;
  conformingSamples: number;
}

const COLORS = {
  primary: '#2563eb',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  info: '#06b6d4'
};

const PIE_COLORS = ['#10b981', '#ef4444']; // Vert pour conforme, Rouge pour non-conforme

const QualityControlDashboardPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [timeRange, setTimeRange] = useState<string>('month');
  const [selectedSite, setSelectedSite] = useState<string>('all');
  
  // Filtres pour les graphiques
  const [chartSiteFilter, setChartSiteFilter] = useState<string>('');
  const [chartProductFilter, setChartProductFilter] = useState<string>('');
  const [chartYearFilter, setChartYearFilter] = useState<string>('');
  const [chartMonthFilter, setChartMonthFilter] = useState<string>('');
  const [chartAjDlcFilter, setChartAjDlcFilter] = useState<string>('');
  
  // Fonction pour générer les titres dynamiques des graphiques
  const generateChartTitle = (baseTitle: string): string => {
    const filters = [];
    
    // Ajouter le produit en premier s'il est sélectionné
    if (chartProductFilter && chartProductFilter !== '') {
      filters.push(chartProductFilter);
    }
    
    // Ajouter le site entre parenthèses s'il est sélectionné
    if (chartSiteFilter && chartSiteFilter !== '') {
      if (filters.length > 0) {
        filters.push(`(${chartSiteFilter})`);
      } else {
        filters.push(`Site ${chartSiteFilter}`);
      }
    }
    
    // Construire le titre final
    if (filters.length > 0) {
      return `${baseTitle} - ${filters.join(' ')}`;
    }
    
    return baseTitle;
  };

  // Fonction pour générer le sous-titre avec les filtres temporels
  const generateFilterSubtitle = (): string => {
    const parts = [];
    
    // Année
    const yearText = chartYearFilter && chartYearFilter !== '' ? chartYearFilter : 'Tous';
    parts.push(`Année: ${yearText}`);
    
    // Mois
    let monthText = 'Tous';
    if (chartMonthFilter && chartMonthFilter !== '') {
      const monthNames = {
        '1': 'Janvier', '2': 'Février', '3': 'Mars', '4': 'Avril',
        '5': 'Mai', '6': 'Juin', '7': 'Juillet', '8': 'Août',
        '9': 'Septembre', '10': 'Octobre', '11': 'Novembre', '12': 'Décembre'
      };
      monthText = monthNames[chartMonthFilter as keyof typeof monthNames] || chartMonthFilter;
    }
    parts.push(`Mois: ${monthText}`);
    
    // AJ/DLC entre parenthèses seulement s'il est filtré
    if (chartAjDlcFilter && chartAjDlcFilter !== '' && chartAjDlcFilter !== 'Tous') {
      parts.push(`(${chartAjDlcFilter})`);
    }
    
    return parts.join('  ');
  };

  // 🖨️ Fonction pour imprimer seulement les graphiques
  const handlePrintCharts = () => {
    // Ajouter la date d'impression au titre
    const currentDate = new Date().toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    // Créer un style temporaire avec la date
    const printStyle = document.createElement('style');
    printStyle.id = 'print-date-style';
    printStyle.innerHTML = `
      @media print {
        body.printing-charts::after {
          content: "Imprimé le ${currentDate}";
          position: absolute !important;
          bottom: 20px !important;
          right: 20px !important;
          font-size: 10px !important;
          color: #666 !important;
          visibility: visible !important;
        }
      }
    `;
    document.head.appendChild(printStyle);
    
    // Ajouter une classe spéciale au body pour l'impression
    document.body.classList.add('printing-charts');
    
    // Déclencher l'impression
    window.print();
    
    // Retirer la classe et le style après l'impression
    setTimeout(() => {
      document.body.classList.remove('printing-charts');
      const styleElement = document.getElementById('print-date-style');
      if (styleElement) {
        styleElement.remove();
      }
    }, 1000);
  };

  // États pour les nouvelles tables Air Statique
  const [airStaticLocations, setAirStaticLocations] = useState<any[]>([]);
  const [ufcCountTable, setUfcCountTable] = useState<any[]>([]);

  // Fonction pour classifier les zones d'air statique (temporaire - sera remplacée)
  const getZoneFromAirStaticProduct = (product: string): string => {
    const location = airStaticLocations.find(loc => loc.lieu === product);
    return location ? `Zone ${location.zone}` : 'Zone Inconnue';
  };

  // Fonction pour obtenir les lieux d'une zone (temporaire - sera remplacée)
  const getLocationsForZone = (zoneName: string): string[] => {
    const zone = zoneName.replace('Zone ', '');
    return airStaticLocations
      .filter(loc => loc.zone === zone)
      .map(loc => loc.lieu);
  };

  // Fonction de calcul UFC automatique
  const calculateUfcFromCount = (levuresComptees: number, volumePrelevement: number): number => {
    // Trouver la ligne correspondante dans la table UFC
    const ufcRow = ufcCountTable.find(row => row.levures_comptees === levuresComptees);
    
    if (!ufcRow) {
      console.warn(`⚠️ Aucune donnée UFC trouvée pour ${levuresComptees} levures comptées`);
      return 0;
    }

    // Retourner la valeur UFC selon le volume
    switch (volumePrelevement) {
      case 100:
        return ufcRow.volume_100ml || 0;
      case 250:
        return ufcRow.volume_250ml || 0;
      case 500:
        return ufcRow.volume_500ml || 0;
      default:
        console.warn(`⚠️ Volume de prélèvement non supporté: ${volumePrelevement}mL`);
        return 0;
    }
  };

  // Fonction pour valider la conformité Air Statique avec calcul automatique
  const validateAirStaticConformity = (lieu: string, levuresComptees: number): 'conforme' | 'non-conforme' | 'inconnu' => {
    // Trouver les informations du lieu
    const location = airStaticLocations.find(loc => loc.lieu === lieu);
    if (!location) {
      console.warn(`⚠️ Lieu non trouvé: ${lieu}`);
      return 'inconnu';
    }

    // Calculer les UFC/g automatiquement
    const ufcCalcule = calculateUfcFromCount(levuresComptees, location.volume_prelevement);
    
    console.log(`🧮 CALCUL UFC pour ${lieu}:`, {
      levuresComptees,
      volumePrelevement: location.volume_prelevement,
      ufcCalcule,
      seuil: location.limite_max,
      operateur: location.comparison_operator
    });

    // Comparer avec le seuil
    let isConforme = false;
    if (location.comparison_operator === '=') {
      isConforme = ufcCalcule === location.limite_max;
    } else if (location.comparison_operator === '<') {
      isConforme = ufcCalcule < location.limite_max;
    }

    return isConforme ? 'conforme' : 'non-conforme';
  };

  // Composant de tooltip personnalisé pour afficher les lieux avec détails
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;

    const isAirStatic = chartProductFilter === 'Air Statique';
    
    if (isAirStatic) {
      // Mode Air Statique : afficher les lieux de la zone avec détails par lieu
      const zoneName = label;
      const locations = getLocationsForZone(zoneName);
      const data = payload[0]?.payload;
      
      // Analyser les échantillons de cette zone pour déterminer la conformité par lieu
      const filteredSamples = getFilteredSamples();
      const zoneLocationDetails = locations.map(location => {
        const locationSamples = filteredSamples.filter(s => 
          s.brand === 'Air Statique' && s.product === location
        );
        const samplesWithResult = locationSamples.filter(s => s.resultat && s.resultat.trim() !== '');
        const conformingSamples = samplesWithResult.filter(s => 
          s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
        ).length;
        const nonConformingSamples = samplesWithResult.length - conformingSamples;
        
        return {
          location,
          total: samplesWithResult.length,
          conforming: conformingSamples,
          nonConforming: nonConformingSamples,
          hasData: samplesWithResult.length > 0
        };
      });
      
      return (
        <div className="bg-white border border-gray-300 rounded-lg shadow-lg p-4 max-w-sm">
          <h4 className="font-semibold text-gray-900 mb-2">{zoneName}</h4>
          
          <div className="space-y-1 text-sm mb-3">
            <div className="flex justify-between">
              <span>Total échantillons:</span>
              <span className="font-medium">{data?.totalSamples || 0}</span>
            </div>
            <div className="flex justify-between text-green-600">
              <span>Conformes:</span>
              <span className="font-medium">{data?.conformingSamples || 0}</span>
            </div>
            <div className="flex justify-between text-red-600">
              <span>Non-conformes:</span>
              <span className="font-medium">{data?.nonConformingSamples || 0}</span>
            </div>
          </div>
          
          <div className="pt-3 border-t border-gray-200">
            <h5 className="font-medium text-gray-700 mb-2">Détail par lieu:</h5>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {zoneLocationDetails.map((detail, index) => (
                <div key={index} className="text-xs flex items-center justify-between">
                  <span className="text-gray-700">• {detail.location}</span>
                  {detail.hasData ? (
                    <div className="flex items-center gap-1">
                      {detail.conforming > 0 && (
                        <span className="text-green-600 font-medium">
                          ✓{detail.conforming}
                        </span>
                      )}
                      {detail.nonConforming > 0 && (
                        <span className="text-red-600 font-medium">
                          ✗{detail.nonConforming}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-gray-400 text-xs">Pas de données</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    } else {
      // Mode normal : tooltip standard
      return (
        <div className="bg-white border border-gray-300 rounded-lg shadow-lg p-3">
          <h4 className="font-semibold text-gray-900 mb-2">{label}</h4>
          <div className="space-y-1 text-sm">
            {payload.map((entry: any, index: number) => (
              <div key={index} className="flex justify-between" style={{ color: entry.color }}>
                <span>{entry.name}:</span>
                <span className="font-medium">{Math.abs(entry.value)}%</span>
              </div>
            ))}
          </div>
        </div>
      );
    }
  };
  
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
    totalSamples: 0,
    conformityRate: 0,
    analysisInProgress: 0,
    waitingReading: 0,
    samplesWithResult: 0,
    conformingSamples: 0
  });

  // Fonction pour charger les données Air Statique
  const loadAirStaticData = async () => {
    try {
      console.log('🌪️ Chargement des données Air Statique...');
      
      // Charger les lieux Air Statique
      const { data: locationsData, error: locationsError } = await supabase
        .from('air_static_locations')
        .select('*')
        .eq('is_active', true)
        .order('lieu', { ascending: true });

      if (locationsError) {
        console.error('❌ Erreur chargement lieux Air Statique:', locationsError);
        setAirStaticLocations([]);
      } else {
        console.log('✅ Lieux Air Statique chargés:', locationsData?.length || 0);
        setAirStaticLocations(locationsData || []);
      }

      // Charger la table UFC Count
      const { data: ufcData, error: ufcError } = await supabase
        .from('ufc_count_levures_moisissures')
        .select('*')
        .order('levures_comptees', { ascending: true });

      if (ufcError) {
        console.error('❌ Erreur chargement table UFC:', ufcError);
        setUfcCountTable([]);
      } else {
        console.log('✅ Table UFC Count chargée:', ufcData?.length || 0);
        setUfcCountTable(ufcData || []);
      }

    } catch (error) {
      console.error('💥 Erreur générale chargement Air Statique:', error);
    }
  };

  // Configuration de la mise à jour automatique avec Supabase
  useEffect(() => {
    loadDashboardData();
    loadAirStaticData();
    
    // Configuration des notifications en temps réel
    const channel = supabase
      .channel('dashboard-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'samples'
        },
        (payload) => {
          console.log('🔔 Mise à jour détectée dans la base de données:', payload);
          setLastUpdate(new Date());
          // Recharger les données après un court délai
          setTimeout(() => {
            loadDashboardData();
          }, 1000);
        }
      )
      .subscribe();

    // Mise à jour automatique toutes les 5 minutes
    const interval = setInterval(() => {
      loadDashboardData();
    }, 300000); // 5 minutes = 5 * 60 * 1000 millisecondes

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [timeRange, selectedSite]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      console.log('🔄 Chargement des données du tableau de bord...');
      
      // Calculer la date de début selon la période sélectionnée
    const now = new Date();
    let startDate: Date;
    
    switch (timeRange) {
        case 'week':
          startDate = subDays(now, 7);
          break;
      case 'month':
        startDate = subMonths(now, 1);
        break;
      case 'quarter':
        startDate = subMonths(now, 3);
        break;
      case 'year':
        startDate = subMonths(now, 12);
        break;
      default:
          startDate = subMonths(now, 1);
      }
      
      // Requête pour récupérer les échantillons de base
      let query = supabase
        .from('samples')
        .select('id, number, product, brand, site, status, created_at, fabrication, aj_dlc, ph, aspect, smell, taste, texture, acidity, of_value, enterobacteria, yeast_mold, lab_comment, assigned_to, modified_at, form_id')
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: false });

      if (selectedSite !== 'all') {
        query = query.eq('site', selectedSite);
      }

      const { data: samplesData, error } = await query;

      if (error) {
        console.error('❌ Erreur lors du chargement des données:', error);
        toast({
          title: "Erreur",
          description: "Impossible de charger les données du tableau de bord",
          variant: "destructive",
        });
        return;
      }

      if (samplesData && samplesData.length > 0) {
        console.log(`📊 ${samplesData.length} échantillons récupérés`);
        
        // Mapper les données pour convertir aj_dlc en ajDlc
        const mappedSamples = samplesData.map((sample: any) => ({
          ...sample,
          ajDlc: sample.aj_dlc || 'DLC'
        }));
        
        // Récupérer la colonne resultat séparément
        console.log('�� Récupération des résultats finaux...');
        const { data: resultatData, error: resultatError } = await supabase
          .from('samples')
          .select('id, resultat')
          .in('id', mappedSamples.map(s => s.id));

        let samplesWithResultat: Sample[];
        
        if (resultatError) {
          console.warn('⚠️ Erreur récupération resultat:', resultatError.message);
          samplesWithResultat = mappedSamples.map(sample => ({
            ...sample,
            resultat: null
          })) as Sample[];
        } else if (resultatData && Array.isArray(resultatData)) {
          console.log(`✅ ${resultatData.length} résultats récupérés`);
          const resultatMap = new Map(resultatData.map((r: any) => [r.id, r.resultat]));
          samplesWithResultat = mappedSamples.map(sample => ({
            ...sample,
            resultat: resultatMap.get(sample.id) || null
          })) as Sample[];
          
          const withResultCount = samplesWithResultat.filter(s => s.resultat && s.resultat.trim() !== '').length;
          console.log(`🎯 ${withResultCount} échantillons avec résultat final`);
        } else {
          samplesWithResultat = mappedSamples.map(sample => ({
            ...sample,
            resultat: null
          })) as Sample[];
        }
        
        setSamples(samplesWithResultat);
        calculateDashboardStats(samplesWithResultat);
      } else {
        console.log('📭 Aucun échantillon trouvé pour la période');
        setSamples([]);
        setDashboardStats({
          totalSamples: 0,
          conformityRate: 0,
          analysisInProgress: 0,
          waitingReading: 0,
          samplesWithResult: 0,
          conformingSamples: 0
        });
      }
      
      setLastUpdate(new Date());
      
    } catch (error) {
      console.error('💥 Erreur générale:', error);
      toast({
        title: "Erreur",
        description: "Une erreur s'est produite lors du chargement",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const calculateDashboardStats = (samplesData: Sample[]) => {
    console.log('📊 Calcul des statistiques simplifiées...');
    
    // 1. Total Échantillons
    const totalSamples = samplesData.length;
    
    // 2. Taux de Conformité basé sur la colonne "resultat"
    const samplesWithResult = samplesData.filter(s => s.resultat && s.resultat.trim() !== '');
    const conformingSamples = samplesWithResult.filter(s => 
      s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
    ).length;
    
    let conformityRate = 0;
    if (samplesWithResult.length > 0) {
      conformityRate = Math.round((conformingSamples / samplesWithResult.length) * 100);
      console.log(`✅ Taux conformité basé sur RÉSULTAT: ${conformityRate}%`);
    } else {
      console.log(`⚠️ Aucun résultat final disponible`);
    }
    
    // 3. Nombre de formulaires en analyse en cours - LOGIQUE IDENTIQUE À AnalysisInProgressPage
    const analysisInProgressSamples = samplesData.filter(s => s.status === 'analyses_en_cours');
    const groupedForms = analysisInProgressSamples.reduce((acc, sample) => {
      const formId = sample.form_id || sample.id; // Utiliser form_id si disponible, sinon id
      if (!acc[formId]) {
        acc[formId] = true;
      }
      return acc;
    }, {} as Record<string, boolean>);
    const analysisInProgress = Object.keys(groupedForms).length;
    console.log(`📝 ${analysisInProgress} formulaires en analyse (${analysisInProgressSamples.length} échantillons)`);
    
    // 4. Nombre de formulaires en lecture en attente
    const waitingReading = samplesData.filter(s => s.status === 'waiting_reading').length;
    
    console.log(`🔍 Statistiques calculées:`);
    console.log(`  - Total échantillons: ${totalSamples}`);
    console.log(`  - Taux conformité: ${conformityRate}% (${conformingSamples}/${samplesWithResult.length})`);
    console.log(`  - En analyse: ${analysisInProgress}`);
    console.log(`  - En attente lecture: ${waitingReading}`);

    setDashboardStats({
      totalSamples,
      conformityRate,
      analysisInProgress,
      waitingReading,
      samplesWithResult: samplesWithResult.length,
      conformingSamples
    });
  };

  // Fonction pour filtrer les échantillons selon les filtres de graphiques
  const getFilteredSamples = () => {
    return samples.filter(sample => {
      if (chartSiteFilter !== '' && sample.site !== chartSiteFilter) return false;
      if (chartProductFilter !== '' && sample.brand !== chartProductFilter) return false;
      if (chartAjDlcFilter !== '' && sample.ajDlc !== chartAjDlcFilter) return false;
      
      // Filtrage par année
      if (chartYearFilter !== '') {
        if (!sample.fabrication) return false;
        const fabricationDate = parseISO(sample.fabrication);
        if (fabricationDate.getFullYear().toString() !== chartYearFilter) return false;
      }
      
      // Filtrage par mois
      if (chartMonthFilter !== '') {
        if (!sample.fabrication) return false;
        const fabricationDate = parseISO(sample.fabrication);
        if ((fabricationDate.getMonth() + 1).toString() !== chartMonthFilter) return false;
      }
      
      return true;
    });
  };

  // Données pour le camembert de conformité
  const getPieChartData = () => {
    const filteredSamples = getFilteredSamples();
    const samplesWithResult = filteredSamples.filter(s => s.resultat && s.resultat.trim() !== '');
    
    if (samplesWithResult.length === 0) {
      return [{ name: 'Aucun résultat', value: 1, color: '#e5e7eb' }];
    }
    
    const conformingSamples = samplesWithResult.filter(s => 
      s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
    ).length;
    
    const nonConformingSamples = samplesWithResult.length - conformingSamples;
    
    const data = [];
    if (conformingSamples > 0) {
      data.push({ name: 'Conforme', value: conformingSamples, color: PIE_COLORS[0] });
    }
    if (nonConformingSamples > 0) {
      data.push({ name: 'Non-conforme', value: nonConformingSamples, color: PIE_COLORS[1] });
    }
    
    return data;
  };

  // Données pour l'histogramme mensuel
  const getMonthlyConformityData = () => {
    const filteredSamples = getFilteredSamples();
    const now = new Date();
    const startDate = subMonths(now, 11); // 12 derniers mois
    
    const months = eachMonthOfInterval({ start: startDate, end: now });
    
    return months.map(month => {
      const monthStart = startOfMonth(month);
      const monthEnd = endOfMonth(month);
      
      const monthSamples = filteredSamples.filter(sample => {
        if (!sample.fabrication) return false;
        const sampleDate = parseISO(sample.fabrication);
        return sampleDate >= monthStart && sampleDate <= monthEnd;
      });
      
      const samplesWithResult = monthSamples.filter(s => s.resultat && s.resultat.trim() !== '');
      
      let conformityRate = 0;
      if (samplesWithResult.length > 0) {
        const conformingSamples = samplesWithResult.filter(s => 
          s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
        ).length;
        conformityRate = Math.round((conformingSamples / samplesWithResult.length) * 100);
      }
      
      return {
        month: format(month, 'MMM yyyy', { locale: fr }),
        conformityRate,
        totalSamples: samplesWithResult.length
      };
    });
  };

  // Données pour le graphique en barres empilées (conformité par type/zone)
  const getStackedBarData = () => {
    const filteredSamples = getFilteredSamples();
    
    // Si aucun échantillon, retourner un tableau vide
    if (filteredSamples.length === 0) {
      return [];
    }
    
    // LOGIQUE CONDITIONNELLE : Air Statique = par zones, Autres = par types
    const isAirStatic = chartProductFilter === 'Air Statique';
    
    let categories: string[] = [];
    let categoryKey: string = '';
    
    if (isAirStatic) {
      // Mode Air Statique : grouper par zones
      categoryKey = 'zone';
      const airStaticSamples = filteredSamples.filter(s => s.brand === 'Air Statique');
      categories = [...new Set(airStaticSamples.map(s => getZoneFromAirStaticProduct(s.product)).filter(Boolean))];
    } else {
      // Mode normal : grouper par types de produits
      categoryKey = 'productType';
      categories = [...new Set(filteredSamples.map(s => s.product).filter(Boolean))];
    }
    
    // Calculer les données par catégorie avec logique -100 à +100
    const data = categories.map(category => {
      let samplesForCategory: Sample[] = [];
      
      if (isAirStatic) {
        // Filtrer les échantillons Air Statique par zone
        samplesForCategory = filteredSamples.filter(s => 
          s.brand === 'Air Statique' && getZoneFromAirStaticProduct(s.product) === category
        );
      } else {
        // Filtrer par type de produit normal
        samplesForCategory = filteredSamples.filter(s => s.product === category);
      }
      
      const samplesWithResult = samplesForCategory.filter(s => s.resultat && s.resultat.trim() !== '');
      
      let conformityValue = 0;
      let nonConformityValue = 0;
      
      if (samplesWithResult.length > 0) {
        const conformingSamples = samplesWithResult.filter(s => 
          s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
        ).length;
        const nonConformingSamples = samplesWithResult.length - conformingSamples;
        
        // Conformité : valeur positive (0 à +100)
        conformityValue = Math.round((conformingSamples / samplesWithResult.length) * 100);
        
        // Non-conformité : valeur négative (0 à -100) 
        nonConformityValue = -Math.round((nonConformingSamples / samplesWithResult.length) * 100);
      }
      
      return {
        [categoryKey]: category,
        productType: category, // Garder pour compatibilité
        conformityRate: conformityValue,
        nonConformityRate: nonConformityValue,
        totalSamples: samplesForCategory.length,
        samplesWithResult: samplesWithResult.length,
        conformingSamples: samplesWithResult.filter(s => 
          s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
        ).length,
        nonConformingSamples: samplesWithResult.length - samplesWithResult.filter(s => 
          s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
        ).length
      };
    });
    
    return data;
  };

  const StatCard = ({ title, value, icon: Icon, color, description }: {
    title: string;
    value: string | number;
    icon: any;
    color: string;
    description?: string;
  }) => (
    <Card className="relative overflow-hidden border-2 border-blue-200">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className={`h-5 w-5 ${color}`} />
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold">{value}</div>
        {description && (
          <p className="text-xs text-muted-foreground mt-2">{description}</p>
        )}
      </CardContent>
    </Card>
  );

  const sites = [...new Set(samples.map(s => s.site).filter(Boolean))];
  const products = [...new Set(samples.map(s => s.brand).filter(Boolean))];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <Header />
      
      <div className="container mx-auto px-4 py-6">
        {/* En-tête */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
          <div className="flex items-center space-x-4 mb-4 md:mb-0">
              <Button 
                variant="outline" 
              size="sm" 
              onClick={() => navigate(-1)}
              className="flex items-center space-x-2"
              >
                <ArrowLeft className="h-4 w-4" />
              <span>Retour</span>
              </Button>
              <div>
              <h1 className="text-3xl font-bold text-gray-900">Tableau de Bord Qualité</h1>
              <p className="text-gray-600">Vue d'ensemble des contrôles et analyses</p>
              {/* ❌ Badges masqués comme demandé */}
              <div className="hidden">
                {dashboardStats.samplesWithResult > 0 ? (
                  <Badge variant="default" className="text-xs">
                    ✅ Conformité basée sur {dashboardStats.samplesWithResult} résultats finaux
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">
                    ⚠️ En attente de résultats finaux
                  </Badge>
                )}
                <Badge variant="outline" className="text-xs">
                  <RefreshCw className="h-3 w-3 mr-1" />
                  Mis à jour: {format(lastUpdate, 'HH:mm:ss')}
                </Badge>
              </div>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4">
            <Select value={selectedSite} onValueChange={setSelectedSite}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Tous les sites" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les sites</SelectItem>
                {sites.map(site => (
                  <SelectItem key={site} value={site!}>{site}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week">7 jours</SelectItem>
                <SelectItem value="month">1 mois</SelectItem>
                <SelectItem value="quarter">3 mois</SelectItem>
                <SelectItem value="year">1 an</SelectItem>
              </SelectContent>
            </Select>
            
            <Button 
              variant="outline" 
              size="sm"
              onClick={loadDashboardData}
              disabled={loading}
              className="flex items-center space-x-2"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </Button>

            {/* 🖨️ Bouton d'impression des graphiques */}
            <Button 
              variant="outline" 
              size="sm"
              onClick={handlePrintCharts}
              className="print-charts-button flex items-center space-x-2"
              title="Imprimer uniquement les 3 graphiques"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimer Graphiques</span>
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {[...Array(4)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </CardHeader>
                <CardContent>
                  <div className="h-8 bg-gray-200 rounded w-1/2"></div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <>
            {/* Les 4 statistiques principales */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <StatCard
                title="Total Échantillons"
                value={dashboardStats.totalSamples}
                icon={Beaker}
                color="text-blue-600"
                description="Échantillons dans la période"
              />
              
              <StatCard
                title="Taux de Conformité"
                value={dashboardStats.samplesWithResult > 0 ? `${dashboardStats.conformityRate}%` : 'N/A'}
                icon={Award}
                color="text-green-600"
                description={
                  dashboardStats.samplesWithResult > 0 
                    ? `${dashboardStats.conformingSamples}/${dashboardStats.samplesWithResult} conformes`
                    : "Basé sur la colonne Résultat"
                }
              />
              
              <StatCard
                title="En Analyse"
                value={dashboardStats.analysisInProgress}
                icon={Activity}
                color="text-orange-600"
                description="Formulaires en cours d'analyse"
              />
              
              <StatCard
                title="Lecture en Attente"
                value={dashboardStats.waitingReading}
                icon={Clock}
                color="text-purple-600"
                description="Formulaires en attente de lecture"
              />
            </div>

            {/* Filtres pour les graphiques */}
            <div className="flex flex-wrap gap-4 mb-6 p-4 bg-white rounded-lg shadow-sm border-2 border-blue-200">
            <div className="flex items-center space-x-2">
                <Filter className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium">Filtrer les graphiques:</span>
              </div>
              
              <Select value={chartSiteFilter} onValueChange={setChartSiteFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Site" />
                </SelectTrigger>
                <SelectContent>
                  {sites.map(site => (
                    <SelectItem key={site} value={site!}>{site}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Select value={chartProductFilter} onValueChange={setChartProductFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Gamme" />
                </SelectTrigger>
                <SelectContent>
                  {products.map(product => (
                    <SelectItem key={product} value={product!}>{product}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={chartYearFilter} onValueChange={setChartYearFilter}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue placeholder="Année" />
                </SelectTrigger>
                <SelectContent>
                  {(() => {
                    const years = [...new Set(samples
                      .filter(s => s.fabrication)
                      .map(s => parseISO(s.fabrication).getFullYear())
                      .sort((a, b) => b - a)
                    )];
                    return years.map(year => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ));
                  })()}
                </SelectContent>
              </Select>

              <Select value={chartMonthFilter} onValueChange={setChartMonthFilter}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue placeholder="Mois" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Jan</SelectItem>
                  <SelectItem value="2">Fév</SelectItem>
                  <SelectItem value="3">Mar</SelectItem>
                  <SelectItem value="4">Avr</SelectItem>
                  <SelectItem value="5">Mai</SelectItem>
                  <SelectItem value="6">Juin</SelectItem>
                  <SelectItem value="7">Juil</SelectItem>
                  <SelectItem value="8">Août</SelectItem>
                  <SelectItem value="9">Sep</SelectItem>
                  <SelectItem value="10">Oct</SelectItem>
                  <SelectItem value="11">Nov</SelectItem>
                  <SelectItem value="12">Déc</SelectItem>
                </SelectContent>
              </Select>

              <Select value={chartAjDlcFilter} onValueChange={setChartAjDlcFilter}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue placeholder="AJ/DLC" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AJ">AJ</SelectItem>
                  <SelectItem value="DLC">DLC</SelectItem>
                </SelectContent>
              </Select>
              
              {/* Affichage des filtres actifs */}
              {(chartSiteFilter !== '' || chartProductFilter !== '' || chartYearFilter !== '' || chartMonthFilter !== '' || chartAjDlcFilter !== '') && (
                <div className="flex items-center space-x-2 ml-4 pl-4 border-l border-gray-300">
                  <span className="text-xs text-gray-500">Filtres actifs:</span>
                  {chartSiteFilter !== '' && (
                    <Badge variant="secondary" className="text-xs">
                      Site: {chartSiteFilter}
                    </Badge>
                  )}
                  {chartProductFilter !== '' && (
                    <Badge variant="secondary" className="text-xs">
                      Produit: {chartProductFilter}
                    </Badge>
                  )}
                  {chartYearFilter !== '' && (
                    <Badge variant="secondary" className="text-xs">
                      Année: {chartYearFilter}
                    </Badge>
                  )}
                  {chartMonthFilter !== '' && (
                    <Badge variant="secondary" className="text-xs">
                      Mois: {chartMonthFilter === '1' ? 'Jan' : chartMonthFilter === '2' ? 'Fév' : chartMonthFilter === '3' ? 'Mar' : chartMonthFilter === '4' ? 'Avr' : chartMonthFilter === '5' ? 'Mai' : chartMonthFilter === '6' ? 'Juin' : chartMonthFilter === '7' ? 'Juil' : chartMonthFilter === '8' ? 'Août' : chartMonthFilter === '9' ? 'Sep' : chartMonthFilter === '10' ? 'Oct' : chartMonthFilter === '11' ? 'Nov' : 'Déc'}
                    </Badge>
                  )}
                  {chartAjDlcFilter !== '' && (
                    <Badge variant="secondary" className="text-xs">
                      AJ/DLC: {chartAjDlcFilter}
                    </Badge>
                  )}
                  <Button
                    variant="ghost" 
                    size="sm"
                    onClick={() => {
                      setChartSiteFilter('');
                      setChartProductFilter('');
                      setChartYearFilter('');
                      setChartMonthFilter('');
                      setChartAjDlcFilter('');
                    }}
                    className="h-6 px-2 text-xs text-gray-500 hover:text-gray-700"
                  >
                    ✕ Effacer
                  </Button>
                </div>
              )}
          </div>
          
            {/* 📊 Graphiques côte à côte - Zone d'impression */}
            <div id="charts-container" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Camembert de conformité */}
            <Card className="border-2 border-blue-200">
                <CardHeader>
                  <CardTitle className="text-lg font-bold">{generateChartTitle('Taux de Conformité')}</CardTitle>
                  <CardDescription className="text-sm text-gray-600 mt-1">{generateFilterSubtitle()}</CardDescription>
              </CardHeader>
                <CardContent>
                  <div className="flex flex-col lg:flex-row items-center justify-between">
                    {/* Graphique camembert */}
                    <div className="w-full lg:w-2/3 h-80">
                      <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                            data={getPieChartData()}
                        cx="50%"
                        cy="50%"
                            innerRadius={60}
                            outerRadius={120}
                            paddingAngle={5}
                        dataKey="value"
                      >
                            {getPieChartData().map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                          <Tooltip 
                            formatter={(value: number, name: string, props: any) => {
                              const data = getPieChartData();
                              const total = data.reduce((sum, item) => sum + item.value, 0);
                              const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
                              return [`${percentage}%`, name];
                            }}
                          />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                    </div>
                    
                    {/* Panneau d'information à côté */}
                    <div className="w-full lg:w-1/3 lg:pl-6 mt-4 lg:mt-0">
                      <div className="space-y-4">
                        {/* Statistiques filtrées */}
                        <div className="bg-blue-50 p-4 rounded-lg">
                          <h4 className="font-semibold text-sm text-blue-700 mb-2">Résultats filtrés</h4>
                          <div className="space-y-2">
                            {(() => {
                              const filteredSamples = getFilteredSamples();
                              const samplesWithResult = filteredSamples.filter(s => s.resultat && s.resultat.trim() !== '');
                              const conformingSamples = samplesWithResult.filter(s => 
                                s.resultat && s.resultat.toLowerCase().includes('conforme') && !s.resultat.toLowerCase().includes('non')
                              ).length;
                              
                              return (
                                <>
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-blue-600">Total échantillons:</span>
                                    <span className="font-bold text-blue-800">{filteredSamples.length}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-green-600">Conformes:</span>
                                    <span className="font-bold text-green-700">{conformingSamples}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-red-600">Non-conformes:</span>
                                    <span className="font-bold text-red-700">{samplesWithResult.length - conformingSamples}</span>
                                  </div>
                                  {samplesWithResult.length > 0 && (
                                    <div className="pt-2 border-t border-blue-200">
                                      <div className="flex items-center justify-between text-sm">
                                        <span className="text-blue-600">Taux conformité:</span>
                                        <span className="font-bold text-lg text-blue-800">
                                          {Math.round((conformingSamples / samplesWithResult.length) * 100)}%
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
              </CardContent>
            </Card>
            
              {/* Histogramme mensuel */}
            <Card className="border-2 border-blue-200">
                <CardHeader>
                  <CardTitle className="text-lg font-bold">{generateChartTitle('Évolution Mensuelle')}</CardTitle>
                  <CardDescription className="text-sm text-gray-600 mt-1">{generateFilterSubtitle()}</CardDescription>
              </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getMonthlyConformityData()}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="month" 
                      angle={-45} 
                      textAnchor="end" 
                          height={60}
                    />
                    <YAxis 
                      domain={[0, 100]}
                          tickFormatter={(value) => `${value}%`}
                        />
                        <Tooltip 
                          formatter={(value: number, name: string) => [
                            `${value}%`, 
                            'Taux de Conformité'
                          ]}
                          labelFormatter={(label) => `Mois: ${label}`}
                    />
                    <Bar 
                          dataKey="conformityRate" 
                          fill={COLORS.success}
                          radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
                  </div>
              </CardContent>
            </Card>
          </div>
          
            {/* 📊 Graphique en barres empilées - Répartition des types de produits */}
            <div id="third-chart" className="mt-6">
          <Card className="border-2 border-blue-200">
                <CardHeader>
                  <CardTitle className="text-lg font-bold">{generateChartTitle(
                    chartProductFilter === 'Air Statique' ? '% Conformité par Zone' : '% Conformité par Type'
                  )}</CardTitle>
                  <CardDescription className="text-sm text-gray-600 mt-1">{generateFilterSubtitle()}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getStackedBarData()}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" strokeOpacity={0.5} />
                        <XAxis 
                          dataKey="productType" 
                          angle={-45}
                          textAnchor="end"
                          height={60}
                          fontSize={11}
                          interval={0}
                        />
                        <YAxis 
                          domain={[-100, 100]}
                          tickFormatter={(value) => `${value}%`}
                          fontSize={12}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend />
                        <Bar 
                          dataKey="conformityRate"
                          fill={COLORS.success}
                          radius={[4, 4, 0, 0]}
                          name="Conformité"
                        />
                        <Bar 
                          dataKey="nonConformityRate"
                          fill={COLORS.danger}
                          radius={[0, 0, 4, 4]}
                          name="Non-conformité"
                        />
                        <ReferenceLine y={0} stroke="#000" strokeDasharray="3 3" strokeWidth={2} />
                        <ReferenceLine y={100} stroke="#e5e7eb" strokeDasharray="5 5" strokeOpacity={0.3} />
                        <ReferenceLine y={-100} stroke="#e5e7eb" strokeDasharray="5 5" strokeOpacity={0.3} />
                      </BarChart>
                    </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
          </>
        )}
      </div>
    </div>
  );
};

export default QualityControlDashboardPage; 