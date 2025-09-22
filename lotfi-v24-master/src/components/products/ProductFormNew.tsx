// Composant de formulaire de produit - Workflow simplifié selon vos spécifications
import React, { useState, useEffect } from 'react';
import { ProductData, BacterieSelection, BacterieType, ValidationErrors } from '../../types/products';
import { ProductValidationService } from '../../services/ProductValidationService';
import { useTraceability } from '../../hooks/useTraceability';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Checkbox } from '../ui/checkbox';
import { Badge } from '../ui/badge';
import { supabase } from '../../integrations/supabase/client';

interface ProductFormProps {
  initialData?: Partial<ProductData>;
  siteId: string;
  onSubmit: (data: ProductData, bacteries: BacterieSelection[]) => Promise<void>;
  onCancel: () => void;
  loading?: boolean;
}

export const ProductFormNew: React.FC<ProductFormProps> = ({
  initialData,
  siteId,
  onSubmit,
  onCancel,
  loading = false
}) => {
  const { user } = useAuth();
  const { logAction } = useTraceability();
  
  const [formData, setFormData] = useState<Partial<ProductData>>({
    nom: '',
    type_produit: '',
    description: '',
    ph_seuil: '',
    actif: true,
    ...initialData
  });
  
  const [bacteriesDisponibles, setBacteriesDisponibles] = useState<BacterieType[]>([]);
  const [bacteriesSelectionnees, setBacteriesSelectionnees] = useState<BacterieSelection[]>([]);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [isValid, setIsValid] = useState(false);
  
  // Charger les bactéries disponibles
  useEffect(() => {
    const loadBacteries = async () => {
      try {
        const { data, error } = await supabase
          .from('bacteries_types')
          .select('*')
          .eq('actif', true)
          .order('nom');
        
        if (error) throw error;
        setBacteriesDisponibles(data || []);
      } catch (error) {
        console.error('Erreur lors du chargement des bactéries:', error);
      }
    };
    
    loadBacteries();
  }, []);
  
  // Validation en temps réel
  useEffect(() => {
    const validation = ProductValidationService.validateProduct(formData);
    setErrors(validation.errors);
    setIsValid(validation.isValid && bacteriesSelectionnees.length > 0);
  }, [formData, bacteriesSelectionnees]);
  
  const handleInputChange = (field: keyof ProductData, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    
    // Validation du champ spécifique
    const fieldError = ProductValidationService.validateField(field, value, formData);
    if (fieldError) {
      setErrors(prev => ({ ...prev, [field]: fieldError }));
    } else {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };
  
  const handleBacterieToggle = (bacterie: BacterieType) => {
    const isSelected = bacteriesSelectionnees.some(b => b.bacterie_id === bacterie.id);
    
    if (isSelected) {
      // Désélectionner
      setBacteriesSelectionnees(prev => 
        prev.filter(b => b.bacterie_id !== bacterie.id)
      );
    } else {
      // Sélectionner avec seuil par défaut
      const nouvelleBacterie: BacterieSelection = {
        bacterie_id: bacterie.id,
        nom: bacterie.nom,
        seuil: '< 10', // Seuil par défaut
        actif: true
      };
      setBacteriesSelectionnees(prev => [...prev, nouvelleBacterie]);
    }
  };
  
  const handleSeuilChange = (bacterieId: string, nouveauSeuil: string) => {
    setBacteriesSelectionnees(prev => 
      prev.map(b => 
        b.bacterie_id === bacterieId 
          ? { ...b, seuil: nouveauSeuil }
          : b
      )
    );
  };
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!isValid) {
      return;
    }
    
    try {
      await onSubmit(formData as ProductData, bacteriesSelectionnees);
      
      // Log de la création/modification
      if (initialData) {
        await logAction(
          'UPDATE',
          'produits',
          initialData.id || '',
          initialData,
          formData,
          {
            reason: 'Modification des paramètres du produit',
            category: 'PRODUCT_UPDATE',
            impact: 'MEDIUM'
          }
        );
      } else {
        await logAction(
          'CREATE',
          'produits',
          'new',
          null,
          formData,
          {
            reason: 'Création d\'un nouveau produit',
            category: 'PRODUCT_CREATION',
            impact: 'HIGH'
          }
        );
      }
    } catch (error) {
      console.error('Erreur lors de la soumission:', error);
    }
  };
  
  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Informations de base */}
      <Card>
        <CardHeader>
          <CardTitle>1️⃣ Informations de Base</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="nom">Nom du Produit *</Label>
              <Input
                id="nom"
                value={formData.nom || ''}
                onChange={(e) => handleInputChange('nom', e.target.value)}
                className={errors.nom ? 'border-red-500' : ''}
                placeholder="Ex: Lait UHT 1L"
              />
              {errors.nom && (
                <p className="text-red-600 text-sm">⚠️ {errors.nom}</p>
              )}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="type_produit">Type de Produit *</Label>
              <Select
                value={formData.type_produit || ''}
                onValueChange={(value) => handleInputChange('type_produit', value)}
              >
                <SelectTrigger className={errors.type_produit ? 'border-red-500' : ''}>
                  <SelectValue placeholder="Sélectionner un type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lait">Lait</SelectItem>
                  <SelectItem value="yaourt">Yaourt</SelectItem>
                  <SelectItem value="fromage">Fromage</SelectItem>
                  <SelectItem value="dessert">Dessert Lacté</SelectItem>
                  <SelectItem value="autre">Autre</SelectItem>
                </SelectContent>
              </Select>
              {errors.type_produit && (
                <p className="text-red-600 text-sm">⚠️ {errors.type_produit}</p>
              )}
            </div>
            
            <div className="col-span-2 space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description || ''}
                onChange={(e) => handleInputChange('description', e.target.value)}
                rows={3}
                placeholder="Description du produit..."
              />
            </div>
            
            <div className="col-span-2 flex items-center space-x-2">
              <Checkbox
                id="actif"
                checked={formData.actif || false}
                onCheckedChange={(checked) => handleInputChange('actif', checked)}
              />
              <Label htmlFor="actif">Produit actif (disponible pour les analyses)</Label>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Paramètres PH - Simplifié */}
      <Card>
        <CardHeader>
          <CardTitle>2️⃣ Paramètres PH</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ph_seuil">PH du Produit *</Label>
              <Input
                id="ph_seuil"
                value={formData.ph_seuil || ''}
                onChange={(e) => handleInputChange('ph_seuil', e.target.value)}
                className={errors.ph_seuil ? 'border-red-500' : ''}
                placeholder="Ex: < 7, > 6.5, 6.0-7.0"
              />
              {errors.ph_seuil && (
                <p className="text-red-600 text-sm">⚠️ {errors.ph_seuil}</p>
              )}
              <p className="text-sm text-gray-600">
                Format accepté: &lt; 7, &gt; 6.5, 6.0-7.0, = 6.5
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Sélection des Bactéries */}
      <Card>
        <CardHeader>
          <CardTitle>3️⃣ Bactéries à Analyser</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <p className="text-sm text-gray-600 mb-4">
              Sélectionnez les bactéries à analyser pour ce produit et définissez leurs seuils :
            </p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bacteriesDisponibles.map(bacterie => {
                const isSelected = bacteriesSelectionnees.some(b => b.bacterie_id === bacterie.id);
                const bacterieSelectionnee = bacteriesSelectionnees.find(b => b.bacterie_id === bacterie.id);
                
                return (
                  <div key={bacterie.id} className="border rounded-lg p-4">
                    <div className="flex items-center space-x-3 mb-3">
                      <Checkbox
                        id={`bacterie-${bacterie.id}`}
                        checked={isSelected}
                        onCheckedChange={() => handleBacterieToggle(bacterie)}
                      />
                      <Label htmlFor={`bacterie-${bacterie.id}`} className="font-medium">
                        {bacterie.nom}
                      </Label>
                      <Badge variant="secondary" className="text-xs">
                        {bacterie.unite}
                      </Badge>
                    </div>
                    
                    {isSelected && (
                      <div className="space-y-2">
                        <Label htmlFor={`seuil-${bacterie.id}`}>Seuil *</Label>
                        <Input
                          id={`seuil-${bacterie.id}`}
                          value={bacterieSelectionnee?.seuil || ''}
                          onChange={(e) => handleSeuilChange(bacterie.id, e.target.value)}
                          placeholder="Ex: < 10, > 5, = 100"
                          className="text-sm"
                        />
                        <p className="text-xs text-gray-500">
                          Format: &lt; 10, &gt; 5, = 100, 5-10
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            
            {bacteriesSelectionnees.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <p>Aucune bactérie sélectionnée</p>
                <p className="text-sm">Sélectionnez au moins une bactérie pour continuer</p>
              </div>
            )}
            
            {bacteriesSelectionnees.length > 0 && (
              <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                <h4 className="font-semibold text-green-800 mb-2">Récapitulatif des Bactéries Sélectionnées :</h4>
                <div className="space-y-1">
                  {bacteriesSelectionnees.map(bacterie => (
                    <div key={bacterie.bacterie_id} className="text-sm text-green-700">
                      • {bacterie.nom}: {bacterie.seuil} {bacteriesDisponibles.find(b => b.id === bacterie.bacterie_id)?.unite}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
      
      {/* Actions */}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuler
        </Button>
        <Button 
          type="submit"
          disabled={!isValid || loading}
          className="bg-green-600 hover:bg-green-700"
        >
          {loading ? 'Enregistrement...' : (initialData ? 'Modifier' : 'Créer')}
        </Button>
      </div>
    </form>
  );
};
