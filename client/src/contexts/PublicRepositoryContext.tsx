import { createContext, useContext } from 'react';
import { createPublicRepository } from '../services/publicRepositoryService';

export const PublicRepositoryContext = createContext<ReturnType<typeof createPublicRepository> | null>(null);
export function usePublicRepository() {
  const repository = useContext(PublicRepositoryContext);
  if (!repository) throw new Error('Public repository provider is missing.');
  return repository;
}
