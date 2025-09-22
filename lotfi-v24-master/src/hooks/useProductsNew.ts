// Hook pour la gestion des produits - Workflow simplifié
import { useState, useEffect } from 'react';
import { supabase } from '../integrations/supabase/client';
import { Product, Site, BacterieType, BacterieSelection, ProduitBacterie } from '../types/products';

export const useProductsNew = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [bacteriesTypes, setBacteriesTypes] = useState<BacterieType[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Charger les sites
  const loadSites = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('sites')
        .select('*')
        .eq('actif', true)
        .order('nom');

      if (error) throw error;
      setSites(data || []);
    } catch (error: any) {
      setError(`Erreur lors du chargement des sites: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Charger les types de bactéries
  const loadBacteriesTypes = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('bacteries_types')
        .select('*')
        .eq('actif', true)
        .order('nom');

      if (error) throw error;
      setBacteriesTypes(data || []);
    } catch (error: any) {
      setError(`Erreur lors du chargement des bactéries: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Charger les produits avec leurs bactéries
  const loadProducts = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('produits')
        .select(`
          *,
          site:sites(*),
          bacteries:produit_bacteries(
            *,
            bacterie:bacteries_types(*)
          )
        `)
        .eq('actif', true)
        .order('nom');

      if (error) throw error;
      setProducts(data || []);
    } catch (error: any) {
      setError(`Erreur lors du chargement des produits: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Créer un nouveau produit avec ses bactéries
  const createProduct = async (productData: any, bacteries: BacterieSelection[]) => {
    try {
      setLoading(true);
      setError(null);

      // 1. Créer le produit
      const { data: product, error: productError } = await supabase
        .from('produits')
        .insert([{
          site_id: productData.site_id,
          nom: productData.nom,
          type_produit: productData.type_produit,
          description: productData.description,
          ph_seuil: productData.ph_seuil,
          actif: productData.actif,
          created_by: productData.created_by
        }])
        .select()
        .single();

      if (productError) throw productError;

      // 2. Créer les relations produit-bactéries
      if (bacteries.length > 0) {
        const bacteriesData = bacteries.map(bacterie => ({
          produit_id: product.id,
          bacterie_id: bacterie.bacterie_id,
          seuil: bacterie.seuil,
          actif: bacterie.actif
        }));

        const { error: bacteriesError } = await supabase
          .from('produit_bacteries')
          .insert(bacteriesData);

        if (bacteriesError) throw bacteriesError;
      }

      // 3. Recharger les produits
      await loadProducts();

      return product;
    } catch (error: any) {
      setError(`Erreur lors de la création du produit: ${error.message}`);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Mettre à jour un produit
  const updateProduct = async (id: string, productData: any, bacteries: BacterieSelection[]) => {
    try {
      setLoading(true);
      setError(null);

      // 1. Mettre à jour le produit
      const { error: productError } = await supabase
        .from('produits')
        .update({
          nom: productData.nom,
          type_produit: productData.type_produit,
          description: productData.description,
          ph_seuil: productData.ph_seuil,
          actif: productData.actif,
          updated_by: productData.updated_by,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (productError) throw productError;

      // 2. Supprimer les anciennes relations bactéries
      const { error: deleteError } = await supabase
        .from('produit_bacteries')
        .delete()
        .eq('produit_id', id);

      if (deleteError) throw deleteError;

      // 3. Créer les nouvelles relations bactéries
      if (bacteries.length > 0) {
        const bacteriesData = bacteries.map(bacterie => ({
          produit_id: id,
          bacterie_id: bacterie.bacterie_id,
          seuil: bacterie.seuil,
          actif: bacterie.actif
        }));

        const { error: bacteriesError } = await supabase
          .from('produit_bacteries')
          .insert(bacteriesData);

        if (bacteriesError) throw bacteriesError;
      }

      // 4. Recharger les produits
      await loadProducts();

    } catch (error: any) {
      setError(`Erreur lors de la mise à jour du produit: ${error.message}`);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Supprimer un produit
  const deleteProduct = async (id: string) => {
    try {
      setLoading(true);
      setError(null);

      // Supprimer les relations bactéries d'abord (CASCADE)
      const { error: bacteriesError } = await supabase
        .from('produit_bacteries')
        .delete()
        .eq('produit_id', id);

      if (bacteriesError) throw bacteriesError;

      // Supprimer le produit
      const { error: productError } = await supabase
        .from('produits')
        .delete()
        .eq('id', id);

      if (productError) throw productError;

      // Recharger les produits
      await loadProducts();

    } catch (error: any) {
      setError(`Erreur lors de la suppression du produit: ${error.message}`);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Charger les données initiales
  useEffect(() => {
    loadSites();
    loadBacteriesTypes();
    loadProducts();
  }, []);

  return {
    products,
    sites,
    bacteriesTypes,
    loading,
    error,
    loadProducts,
    loadSites,
    loadBacteriesTypes,
    createProduct,
    updateProduct,
    deleteProduct
  };
};
