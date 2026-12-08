import { useCallback } from 'react';
import { HeadPage } from '../../components/workspace/HeadUI';
import { HeadManuscriptCollection } from '../../components/workspace/HeadManuscriptCollection';
import { useAuth } from '../../hooks/useAuth';
import { useHeadResource } from '../../hooks/useHeadResource';
import { useHeadQuery } from '../../hooks/useHeadQuery';
import { getHeadRepository } from '../../services/headWorkspaceService';
import type { HeadManuscriptList, HeadResource } from '../../types/headWorkspace';

export default function HeadRepository({ resource: supplied }: { resource?: HeadResource<HeadManuscriptList> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const load = useCallback((signal: AbortSignal)=>getHeadRepository(token,requestQuery,signal),[token,requestQuery]);
  const resource = useHeadResource(load,supplied);
  return <HeadPage title="Research Repository" description="Browse approved and archived department research. PDFs require institutional sign-in.">
    <HeadManuscriptCollection resource={resource} query={query} update={update} clear={clear} separateSections repository />
  </HeadPage>;
}
