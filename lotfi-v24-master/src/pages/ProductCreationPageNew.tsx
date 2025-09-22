// Page de création de produit - Workflow simplifié selon vos spécifications
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProductData, BacterieSelection } from '../types/products';
import { ProductFormNew } from '../components/products/ProductFormNew';
import { useProductsNew } from '../hooks/useProductsNew';
import { useTraceability } from '../hooks/useTraceability';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Label } from '../components/ui/label';
import { ArrowLeft, CheckCircle } from 'lucide-react';

export const ProductCreationPageNew: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { logAction } = useTraceability();
  const { sites, bacteriesTypes, createProduct, loading, error } = useProductsNew();
  
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [showForm, setShowForm] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  const handleSiteSelect = (siteId: string) => {
    setSelectedSiteId(siteId);
    setShowForm(true);
  };

  const handleFormSubmit = async (data: ProductData, bacteries: BacterieSelection[]) => {
    try {
      setFormLoading(true);
      
      // Ajouter les métadonnées
      const productData = {
        ...data,
        site_id: selectedSiteId,
        created_by: user?.email || 'unknown',
        updated_by: user?.email || 'unknown'
      };

      // Créer le produit
      const newProduct = await createProduct(productData, bacteries);
      
      // Log de la création
      await logAction(
        'CREATE',
        'produits',
        newProduct.id,
        null,
        productData,
        {
          reason: 'Création d\'un nouveau produit avec bactéries',
          category: 'PRODUCT_CREATION',
          impact: 'HIGH',
          bacteries_count: bacteries.length
        }
      );

      // Redirection vers la gestion des produits
      navigate('/products', { 
        state: { 
          message: 'Produit créé avec succès !',
          type: 'success'
        }
      });
      
    } catch (error: any) {
      console.error('Erreur lors de la création:', error);
      // L'erreur sera gérée par le hook useProductsNew
    } finally {
      setFormLoading(false);
    }
  };

  const handleCancel = () => {
    if (showForm) {
      setShowForm(false);
      setSelectedSiteId('');
    } else {
      navigate('/products');
    }
  };

  const selectedSite = sites.find(site => site.id === selectedSiteId);

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/products')}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Intégration de Nouveau Produit
            </h1>
            <p className="text-gray-600 mt-2">
              Workflow simplifié : Site → Nom → PH → Bactéries → Seuils
            </p>
          </div>
        </div>

        {/* Erreur globale */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800">❌ {error}</p>
          </div>
        )}

        {/* Étape 1: Sélection du site */}
        {!showForm && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-sm font-medium">
                  1
                </span>
                Sélection du Site
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-gray-600">
                  Choisissez le site où ce produit sera analysé :
                </p>
                
                <div className="space-y-2">
                  <Label htmlFor="site-select">Site *</Label>
                  <Select value={selectedSiteId} onValueChange={handleSiteSelect}>
                    <SelectTrigger id="site-select">
                      <SelectValue placeholder="Sélectionner un site" />
                    </SelectTrigger>
                    <SelectContent>
                      {sites.map(site => (
                        <SelectItem key={site.id} value={site.id}>
                          <div className="flex flex-col">
                            <span className="font-medium">{site.nom}</span>
                            {site.adresse && (
                              <span className="text-sm text-gray-500">{site.adresse}</span>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedSiteId && (
                  <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center gap-2 text-green-800">
                      <CheckCircle className="w-5 h-5" />
                      <span className="font-medium">Site sélectionné :</span>
                    </div>
                    <p className="text-green-700 mt-1">
                      {selectedSite?.nom}
                    </p>
                    {selectedSite?.adresse && (
                      <p className="text-green-600 text-sm mt-1">
                        {selectedSite.adresse}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Étape 2: Formulaire de création */}
        {showForm && selectedSite && (
          <div className="space-y-6">
            {/* Récapitulatif du site */}
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-blue-900">Site sélectionné</h3>
                    <p className="text-blue-700">{selectedSite.nom}</p>
                    {selectedSite.adresse && (
                      <p className="text-blue-600 text-sm">{selectedSite.adresse}</p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowForm(false)}
                    className="text-blue-700 border-blue-300"
                  >
                    Changer de site
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Formulaire */}
            <ProductFormNew
              siteId={selectedSiteId}
              onSubmit={handleFormSubmit}
              onCancel={handleCancel}
              loading={formLoading}
            />
          </div>
        )}

        {/* Instructions */}
        <Card className="mt-8 bg-gray-50">
          <CardHeader>
            <CardTitle className="text-lg">📋 Instructions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 text-sm text-gray-700">
              <div className="flex items-start gap-3">
                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs font-medium min-w-[24px] text-center">1</span>
                <div>
                  <strong>Sélection du site :</strong> Choisissez le site où le produit sera analysé
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="bg-green-100 text-green-800 px-2 py-1 rounded-full text-xs font-medium min-w-[24px] text-center">2</span>
                <div>
                  <strong>Nom du produit :</strong> Entrez le nom et type du produit
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-xs font-medium min-w-[24px] text-center">3</span>
                <div>
                  <strong>PH du produit :</strong> Définissez le seuil PH (ex: &lt; 7, &gt; 6.5)
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded-full text-xs font-medium min-w-[24px] text-center">4</span>
                <div>
                  <strong>Bactéries à analyser :</strong> Sélectionnez les bactéries et leurs seuils
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="bg-red-100 text-red-800 px-2 py-1 rounded-full text-xs font-medium min-w-[24px] text-center">5</span>
                <div>
                  <strong>Validation :</strong> Le produit sera intégré dans l'application et la base de données
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
