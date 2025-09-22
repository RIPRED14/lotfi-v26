// Page de gestion des produits - Version avec nouveau workflow
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProductsNew } from '../hooks/useProductsNew';
import { useAuth } from '../contexts/AuthContext';
import { useTraceability } from '../hooks/useTraceability';
import { ProductFormNew } from '../components/products/ProductFormNew';
import { Product, BacterieSelection } from '../types/products';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Plus, Edit, Trash2, Eye, ArrowLeft } from 'lucide-react';

export const ProductsManagementPageNew: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { products, sites, bacteriesTypes, loading, error, loadProducts, updateProduct, deleteProduct } = useProductsNew();
  const { logAction } = useTraceability();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [action, setAction] = useState<'create' | 'edit' | null>(null);
  
  const handleCreateProduct = () => {
    navigate('/products/new');
  };
  
  const handleEditProduct = (product: Product) => {
    setSelectedProduct(product);
    setAction('edit');
    setShowForm(true);
  };

  const handleViewDetails = (product: Product) => {
    setSelectedProduct(product);
    setShowDetails(true);
  };
  
  const handleDeleteProduct = async (product: Product) => {
    if (!user) {
      toast.error('Utilisateur non authentifié');
      return;
    }
    
    if (window.confirm(`Êtes-vous sûr de vouloir supprimer le produit "${product.nom}" ?`)) {
      try {
        await deleteProduct(product.id);
        
        // Log de la suppression
        await logAction(
          'DELETE',
          'produits',
          product.id,
          product,
          null,
          {
            reason: 'Suppression du produit',
            category: 'PRODUCT_DELETION',
            impact: 'HIGH'
          }
        );
        
        toast.success('Produit supprimé avec succès');
        loadProducts();
      } catch (error) {
        toast.error('Erreur lors de la suppression');
      }
    }
  };
  
  const handleFormSubmit = async (productData: any, bacteries: BacterieSelection[]) => {
    if (!user || !selectedProduct) return;
    
    try {
      if (action === 'edit') {
        await updateProduct(selectedProduct.id, productData, bacteries);
        
        // Log de la modification
        await logAction(
          'UPDATE',
          'produits',
          selectedProduct.id,
          selectedProduct,
          productData,
          {
            reason: 'Modification des paramètres du produit',
            category: 'PRODUCT_UPDATE',
            impact: 'MEDIUM',
            bacteries_count: bacteries.length
          }
        );
        
        toast.success('Produit modifié avec succès');
      }
      
      setShowForm(false);
      setSelectedProduct(null);
      setAction(null);
      loadProducts();
    } catch (error) {
      toast.error('Erreur lors de la modification');
    }
  };
  
  const handleFormCancel = () => {
    setShowForm(false);
    setSelectedProduct(null);
    setAction(null);
  };

  const getBacteriesForProduct = (product: Product) => {
    return product.bacteries?.map(pb => ({
      bacterie_id: pb.bacterie_id,
      nom: pb.bacterie?.nom || 'Bactérie inconnue',
      seuil: pb.seuil,
      actif: pb.actif
    })) || [];
  };
  
  if (loading) {
    return (
      <div className="p-6">
        <div className="flex justify-center items-center h-64">
          <div className="text-lg">Chargement des produits...</div>
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="p-6">
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <h3 className="text-red-800 font-semibold">Erreur</h3>
            <p className="text-red-700">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Retour
            </Button>
            <div>
              <h1 className="text-3xl font-bold mb-2">📦 Gestion des Produits</h1>
              <p className="text-gray-600">Gérez les produits et leurs paramètres de qualité microbiologique</p>
            </div>
          </div>
          
          <Button 
            onClick={handleCreateProduct}
            className="bg-green-600 hover:bg-green-700 flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Nouveau Produit
          </Button>
        </div>
        
        {/* Statistiques */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-blue-600">{products.length}</div>
              <div className="text-sm text-gray-600">Produits</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-green-600">{sites.length}</div>
              <div className="text-sm text-gray-600">Sites</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-purple-600">{bacteriesTypes.length}</div>
              <div className="text-sm text-gray-600">Types de Bactéries</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-orange-600">
                {products.filter(p => p.actif).length}
              </div>
              <div className="text-sm text-gray-600">Produits Actifs</div>
            </CardContent>
          </Card>
        </div>
        
        {/* Liste des produits */}
        <Card>
          <CardHeader>
            <CardTitle>Liste des Produits</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produit</TableHead>
                    <TableHead>Site</TableHead>
                    <TableHead>PH</TableHead>
                    <TableHead>Bactéries à Analyser</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map(product => {
                    const bacteries = getBacteriesForProduct(product);
                    return (
                      <TableRow key={product.id}>
                        <TableCell>
                          <div>
                            <div className="font-medium text-lg">{product.nom}</div>
                            <div className="text-sm text-gray-600 capitalize">{product.type_produit}</div>
                            {product.description && (
                              <div className="text-sm text-gray-500 mt-1">{product.description}</div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            <div className="font-medium text-gray-900">{product.site?.nom}</div>
                            {product.site?.adresse && (
                              <div className="text-gray-500">{product.site.adresse}</div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            <Badge variant="outline" className="text-blue-600">
                              {product.ph_seuil || 'Non défini'}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {bacteries.slice(0, 2).map((bacterie, index) => (
                              <div key={index} className="text-xs">
                                <span className="font-medium">{bacterie.nom}:</span>
                                <span className="text-gray-600 ml-1">{bacterie.seuil}</span>
                              </div>
                            ))}
                            {bacteries.length > 2 && (
                              <div className="text-xs text-gray-500">
                                +{bacteries.length - 2} autres...
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={product.actif ? "default" : "destructive"}>
                            {product.actif ? 'Actif' : 'Inactif'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button 
                              variant="outline"
                              size="sm"
                              onClick={() => handleViewDetails(product)}
                              className="flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              Détails
                            </Button>
                            <Button 
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditProduct(product)}
                              className="flex items-center gap-1"
                            >
                              <Edit className="w-3 h-3" />
                              Modifier
                            </Button>
                            <Button 
                              variant="destructive"
                              size="sm"
                              onClick={() => handleDeleteProduct(product)}
                              className="flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              Supprimer
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
        
        {/* Modal de détails */}
        <Dialog open={showDetails} onOpenChange={setShowDetails}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Détails du Produit</DialogTitle>
            </DialogHeader>
            
            {selectedProduct && (
              <div className="space-y-6">
                {/* Informations générales */}
                <Card>
                  <CardHeader>
                    <CardTitle>Informations Générales</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-600">Nom du Produit</label>
                        <div className="text-lg font-semibold">{selectedProduct.nom}</div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-600">Type</label>
                        <div className="capitalize">{selectedProduct.type_produit}</div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-600">Site</label>
                        <div className="font-medium">{selectedProduct.site?.nom}</div>
                        {selectedProduct.site?.adresse && (
                          <div className="text-sm text-gray-500">{selectedProduct.site.adresse}</div>
                        )}
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-600">PH</label>
                        <div className="text-lg font-semibold text-blue-600">
                          {selectedProduct.ph_seuil || 'Non défini'}
                        </div>
                      </div>
                    </div>
                    {selectedProduct.description && (
                      <div>
                        <label className="text-sm font-medium text-gray-600">Description</label>
                        <div className="text-gray-700">{selectedProduct.description}</div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Bactéries à analyser */}
                <Card>
                  <CardHeader>
                    <CardTitle>Bactéries à Analyser</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {getBacteriesForProduct(selectedProduct).map((bacterie, index) => (
                        <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <div className="font-medium">{bacterie.nom}</div>
                            <div className="text-sm text-gray-600">
                              {bacteriesTypes.find(bt => bt.id === bacterie.bacterie_id)?.description}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-lg font-semibold text-green-600">{bacterie.seuil}</div>
                            <div className="text-sm text-gray-500">
                              {bacteriesTypes.find(bt => bt.id === bacterie.bacterie_id)?.unite}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Métadonnées */}
                <Card>
                  <CardHeader>
                    <CardTitle>Métadonnées</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <label className="font-medium text-gray-600">Créé le</label>
                        <div>{new Date(selectedProduct.created_at).toLocaleDateString('fr-FR')}</div>
                      </div>
                      <div>
                        <label className="font-medium text-gray-600">Créé par</label>
                        <div>{selectedProduct.created_by || 'Système'}</div>
                      </div>
                      <div>
                        <label className="font-medium text-gray-600">Modifié le</label>
                        <div>{new Date(selectedProduct.updated_at).toLocaleDateString('fr-FR')}</div>
                      </div>
                      <div>
                        <label className="font-medium text-gray-600">Modifié par</label>
                        <div>{selectedProduct.updated_by || 'Système'}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </DialogContent>
        </Dialog>
        
        {/* Modal de modification */}
        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Modifier le Produit</DialogTitle>
            </DialogHeader>
            
            {selectedProduct && (
              <ProductFormNew
                initialData={selectedProduct}
                siteId={selectedProduct.site_id}
                onSubmit={handleFormSubmit}
                onCancel={handleFormCancel}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};