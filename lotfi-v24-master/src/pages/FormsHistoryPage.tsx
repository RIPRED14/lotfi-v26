import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Header from '@/components/Header';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Eye, Clock, Calendar, ArrowLeft, Filter, Search } from 'lucide-react';
import { 
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface FormEntry {
  id: string;
  title: string;
  date: string;
  brand: string;
  site: string;
  sample_count: number;
  fabrication?: string;
}

const FormsHistoryPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [forms, setForms] = useState<FormEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [dateFilter, setDateFilter] = useState<string>('');

  useEffect(() => {
    loadFormsHistory();
  }, []);

  // Fonction pour formater automatiquement la saisie (ajouter les /)
  const formatDateInput = (value: string): string => {
    // Supprimer tout ce qui n'est pas un chiffre
    const numbers = value.replace(/\D/g, '');
    
    // Limiter à 8 chiffres (JJMMAAAA)
    const limited = numbers.substring(0, 8);
    
    // Ajouter les / automatiquement
    if (limited.length >= 5) {
      return `${limited.substring(0, 2)}/${limited.substring(2, 4)}/${limited.substring(4)}`;
    } else if (limited.length >= 3) {
      return `${limited.substring(0, 2)}/${limited.substring(2)}`;
    } else {
      return limited;
    }
  };

  // Fonction pour convertir le format JJ/MM/AAAA vers AAAA-MM-JJ
  const parseInputDate = (inputDate: string): string | null => {
    if (!inputDate || inputDate.length !== 10) return null;
    
    const parts = inputDate.split('/');
    if (parts.length !== 3) return null;
    
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    const year = parts[2];
    
    // Validation basique
    if (year.length !== 4 || parseInt(month) > 12 || parseInt(day) > 31 || parseInt(month) < 1 || parseInt(day) < 1) return null;
    
    return `${year}-${month}-${day}`;
  };

  // Vérifier si le format de date est valide
  const isValidDateFormat = (dateString: string): boolean => {
    if (!dateString.trim()) return true; // Vide = valide (pas de filtre)
    return parseInputDate(dateString) !== null;
  };

  // Filtrer les formulaires par date de fabrication exacte
  const getFilteredForms = () => {
    if (!dateFilter.trim()) {
      return forms; // Pas de filtre, afficher tous les formulaires
    }

    const targetDate = parseInputDate(dateFilter);
    if (!targetDate) {
      return forms; // Format invalide, afficher tous les formulaires
    }

    return forms.filter(form => {
      if (!form.fabrication) return false;
      
      // Comparer seulement la partie date (ignorer l'heure)
      const formDate = form.fabrication.split('T')[0]; // AAAA-MM-JJ
      return formDate === targetDate;
    });
  };

  const loadFormsHistory = async () => {
    try {
      setLoading(true);
      
      // 1. Récupérer tous les formulaires avec des bactéries complétées
      console.log('🔍 Chargement des formulaires pour l\'historique...');
      
      // D'abord récupérer toutes les bactéries
      const { data: bacteriaData, error: bacteriaError } = await supabase
        .from('form_bacteria_selections')
        .select('*');
        
      if (bacteriaError) {
        console.error("Erreur lors du chargement des bactéries:", bacteriaError);
        toast({
          title: "Erreur",
          description: "Impossible de charger les bactéries",
          variant: "destructive",
          duration: 3000
        });
        setLoading(false);
        return;
      }

      // Grouper les bactéries par form_id et identifier les formulaires entièrement complétés
      const bacteriaByFormId = bacteriaData?.reduce((acc, bacteria) => {
        const formId = bacteria.form_id;
        if (!acc[formId]) {
          acc[formId] = [];
        }
        acc[formId].push(bacteria);
        return acc;
      }, {}) || {};

      // Trouver les formulaires où toutes les bactéries sont complétées
      const fullyCompletedFormIds = Object.entries(bacteriaByFormId)
        .filter(([formId, bacteriaList]: [string, any[]]) => 
          bacteriaList.length > 0 && bacteriaList.every(bacteria => bacteria.status === 'completed')
        )
        .map(([formId]) => formId);

      console.log('📋 Formulaires entièrement complétés:', fullyCompletedFormIds.length);

      // 2. Récupérer les échantillons archivés ET les formulaires entièrement complétés
      const { data: archivedData, error: archivedError } = await supabase
        .from('samples')
        .select('*')
        .eq('status', 'archived')
        .order('created_at', { ascending: false });

      const { data: completedFormsData, error: completedError } = fullyCompletedFormIds.length > 0 
        ? await supabase
            .from('samples')
            .select('*')
            .in('form_id', fullyCompletedFormIds)
            .order('created_at', { ascending: false })
        : { data: [], error: null };
        
      if (archivedError || completedError) {
        console.error("Erreur lors du chargement des formulaires:", archivedError || completedError);
        toast({
          title: "Erreur",
          description: "Impossible de charger l'historique des formulaires",
          variant: "destructive",
          duration: 3000
        });
        setLoading(false);
        return;
      }
      
      // Combiner les données archivées et les formulaires complétés
      const allHistoryData = [
        ...(archivedData || []),
        ...(completedFormsData || [])
      ];

      // Supprimer les doublons basés sur l'ID
      const uniqueHistoryData = allHistoryData.filter((item, index, self) => 
        index === self.findIndex(t => t.id === item.id)
      );
      
      console.log("Données d'historique combinées:", uniqueHistoryData.length);
      
      // Regrouper les données par formulaire
      const formMap = new Map<string, FormEntry>();
      
      if (uniqueHistoryData && uniqueHistoryData.length > 0) {
        // Afficher tous les form_id pour déboguer
        console.log("Tous les form_id trouvés:", uniqueHistoryData.map(item => item.form_id));
        
        // Premier passage pour collecter les informations de base
        uniqueHistoryData.forEach(item => {
          if (item.form_id) {
            console.log("Traitement form_id:", item.form_id, "Type:", typeof item.form_id);
            
            if (!formMap.has(item.form_id)) {
              // Créer une nouvelle entrée de formulaire
              formMap.set(item.form_id, {
                id: item.form_id,
                title: item.report_title || `Formulaire du ${format(new Date(item.created_at), 'dd/MM/yyyy', { locale: fr })}`,
                date: item.created_at,
                brand: item.brand || '',
                site: item.site || '',
                sample_count: 1,
                fabrication: item.fabrication || null // Ajouter la date de fabrication
              });
            } else {
              // Incrémenter le compteur d'échantillons pour un formulaire existant
              const form = formMap.get(item.form_id);
              if (form) {
                form.sample_count += 1;
                // Si pas de fabrication dans l'entrée existante, essayer d'ajouter celle-ci
                if (!form.fabrication && item.fabrication) {
                  form.fabrication = item.fabrication;
                }
              }
            }
          }
        });
      } else {
        console.log("Aucun échantillon trouvé dans l'historique");
      }
      
      // Convertir la Map en tableau pour l'affichage
      const formsList = Array.from(formMap.values()).sort((a, b) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      setForms(formsList);
      
      console.log("✅ Historique des formulaires chargé:", formsList.length);
      
      if (formsList.length === 0) {
        toast({
          title: "Information",
          description: "Aucun formulaire trouvé dans la base de données",
          duration: 3000
        });
      }
    } catch (error) {
      console.error("Erreur lors du chargement de l'historique des formulaires:", error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors du chargement de l'historique",
        variant: "destructive",
        duration: 3000
      });
    } finally {
      setLoading(false);
    }
  };

  // Fonction pour créer un échantillon de test avec un form_id
  const createTestSample = async () => {
    try {
      setLoading(true);
      
      // Créer un form_id unique
      const testFormId = `test-form-${new Date().toISOString().split('T')[0]}-${Math.random().toString(36).substring(2, 7)}`;
      
      // Créer un échantillon de test
      const testSample = {
        number: '01',
        product: 'Produit Test',
        ready_time: '12:00',
        fabrication: (() => {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          return yesterday.toISOString().split('T')[0];
        })(),
        dlc: new Date().toISOString().split('T')[0],
        smell: 'A',
        texture: 'A',
        taste: 'A',
        aspect: 'A',
        status: 'pending',
        brand: 'Test Brand',
        created_at: new Date().toISOString(),
        modified_at: new Date().toISOString(),
        notification_sent: false,
        form_id: testFormId, // Ceci est important pour le test
        report_title: `Formulaire test ${new Date().toLocaleTimeString()}`
      };
      
      console.log("Création d'un échantillon de test avec form_id:", testFormId);
      
      // Insérer dans Supabase
      const { data, error } = await supabase
        .from('samples')
        .insert([testSample])
        .select();
        
      if (error) {
        console.error("Erreur lors de la création de l'échantillon de test:", error);
        toast({
          title: "Erreur",
          description: "Impossible de créer l'échantillon de test",
          variant: "destructive",
          duration: 3000
        });
      } else {
        console.log("Échantillon de test créé avec succès:", data);
        toast({
          title: "Succès",
          description: "Échantillon de test créé avec ID de formulaire: " + testFormId,
          duration: 5000
        });
        
        // Recharger la liste des formulaires
        await loadFormsHistory();
      }
    } catch (error) {
      console.error("Erreur lors de la création de l'échantillon de test:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewForm = (formId: string) => {
    // Naviguer vers la page de visualisation des résultats avec l'ID du formulaire
    navigate(`/saisie-resultats?formId=${formId}&viewMode=archived&bacteriaName=Toutes&readingDay=Terminé`);
  };

  const getBrandName = (brand: string): string => {
    switch(brand) {
      case '1': 
      case 'grand_frais': return 'Grand Frais';
      case '2': return "L'Atelier Dessy";
      case '3': return 'BAIKO';
      case 'fromage_pasteurises': return 'Fromage pasteurises (FP)';
      case 'lait': return 'LAIT';
      case 'gyma_0': return 'GYMA 0%';
      case 'aliments_sante': return 'Aliments Sante (AS)';
      case 'creme_dessert_collet': return 'Créme Dessert Collet';
      case 'dessert_vegetal_non_fermente': return 'Dessert végétal non fermenté';
      case 'eaux_de_rincage': return 'Eaux de rincage';
      case 'mains': return 'Mains';
      case 'air_statique': return 'Air Statique';
      case 'materiel': return 'Materiel';
      default: return brand;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header 
        title="Historique des formulaires" 
        hideMenuItems={['Lectures en Attente', 'Historique', 'Formulaires', 'Administration']} 
      />
      
      <main className="container mx-auto px-4 py-8">
        <Card className="bg-white rounded-lg shadow">
          <CardHeader className="pb-3">
            <div className="flex justify-between items-start">
              <div>
                <CardTitle className="text-2xl font-bold">Historique des formulaires</CardTitle>
                <CardDescription>
                  Tous les formulaires d'analyse créés
                  {dateFilter.trim() && (
                    <span className="ml-2">
                      - {getFilteredForms().length} sur {forms.length} formulaires
                    </span>
                  )}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => navigate('/quality-control')}
                  className="flex items-center space-x-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Retour</span>
                </Button>
                {/* ❌ Boutons "Rafraîchir" et "Créer test" supprimés comme demandé */}
              </div>
            </div>
            
            {/* Section de filtrage par date */}
            <div className="flex items-center gap-4 mt-4 p-4 bg-gray-50 rounded-lg border">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">Filtrer par date de fabrication:</span>
              </div>
              
              <div className="flex items-center gap-2">
                <Input
                  type="text"
                  placeholder="JJ/MM/AAAA"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(formatDateInput(e.target.value))}
                  className={`w-[150px] text-center ${
                    !isValidDateFormat(dateFilter) ? 'border-red-300 bg-red-50' : ''
                  }`}
                  maxLength={10}
                />
                <Search className="h-4 w-4 text-gray-400" />
              </div>
              
              {/* Message d'aide pour le format */}
              {dateFilter.trim() && !isValidDateFormat(dateFilter) && (
                <div className="text-xs text-red-600 ml-2">
                  Format: JJ/MM/AAAA (ex: 15/09/2025)
                </div>
              )}
              
              {/* Indicateur de filtrage actif et bouton reset */}
              {dateFilter.trim() && (
                <div className="flex items-center gap-2 ml-auto">
                  <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                    Date: {dateFilter}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDateFilter('')}
                    className="text-xs h-6 px-2"
                  >
                    ✕ Effacer
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          
          <CardContent>
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center space-x-4">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-[250px]" />
                      <Skeleton className="h-4 w-[200px]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : forms.length === 0 ? (
              <div className="text-center p-10 text-muted-foreground">
                <div className="mx-auto w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                  <Clock className="h-10 w-10 text-gray-400" />
                </div>
                <h3 className="text-lg font-medium text-gray-700 mb-2">Aucun formulaire trouvé</h3>
                <p className="text-gray-500 max-w-md mx-auto">
                  Vous n'avez pas encore créé de formulaires d'analyse ou ils ont tous été supprimés.
                </p>
              </div>
            ) : getFilteredForms().length === 0 ? (
              <div className="text-center p-10 text-muted-foreground">
                <div className="mx-auto w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                  <Filter className="h-10 w-10 text-gray-400" />
                </div>
                <h3 className="text-lg font-medium text-gray-700 mb-2">Aucun formulaire correspondant aux filtres</h3>
                <p className="text-gray-500 max-w-md mx-auto">
                  Aucun formulaire ne correspond aux critères de filtrage sélectionnés.
                  {(selectedSite !== 'all' || selectedMonth !== 'all') && (
                    <>
                      <br />
                      <Button
                        variant="link"
                        onClick={() => {
                          setSelectedSite('all');
                          setSelectedMonth('all');
                        }}
                        className="mt-2 p-0 h-auto text-blue-600"
                      >
                        Réinitialiser les filtres
                      </Button>
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted">
                      <TableHead className="w-[300px]">Titre</TableHead>
                      <TableHead>Date de création</TableHead>
                      <TableHead>Date de fabrication</TableHead>
                      <TableHead>Marque</TableHead>
                      <TableHead>Site</TableHead>
                      <TableHead className="text-center">Échantillons</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {getFilteredForms().map((form) => (
                      <TableRow key={form.id} className="hover:bg-gray-50">
                        <TableCell className="font-medium">{form.title}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 text-gray-600">
                            <Calendar className="h-3 w-3" />
                            {(() => {
                              try {
                                const date = new Date(form.date);
                                if (isNaN(date.getTime())) {
                                  return <span className="text-red-500">Date invalide</span>;
                                }
                                return (
                                  <>
                                    {format(date, 'dd/MM/yyyy', { locale: fr })}
                                    <Clock className="h-3 w-3 ml-2" />
                                    {format(date, 'HH:mm', { locale: fr })}
                                  </>
                                );
                              } catch (error) {
                                console.error('Erreur formatage date:', form.date, error);
                                return <span className="text-red-500">Erreur date</span>;
                              }
                            })()}
                          </div>
                        </TableCell>
                        <TableCell>
                          {form.fabrication ? (
                            <div className="flex items-center gap-1 text-gray-600">
                              <Calendar className="h-3 w-3" />
                              {(() => {
                                try {
                                  const date = new Date(form.fabrication);
                                  if (isNaN(date.getTime())) {
                                    return <span className="text-red-500 text-xs">Date invalide</span>;
                                  }
                                  return format(date, 'dd/MM/yyyy', { locale: fr });
                                } catch (error) {
                                  console.error('Erreur formatage date:', form.fabrication, error);
                                  return <span className="text-red-500 text-xs">Erreur date</span>;
                                }
                              })()}
                            </div>
                          ) : (
                            <span className="text-gray-400 text-sm">Non spécifiée</span>
                          )}
                        </TableCell>
                        <TableCell>{getBrandName(form.brand)}</TableCell>
                        <TableCell>{form.site}</TableCell>
                        <TableCell className="text-center">
                          <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                            {form.sample_count}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-blue-600 border-blue-200 hover:bg-blue-50"
                            onClick={() => handleViewForm(form.id)}
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            Voir
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default FormsHistoryPage; 