import { CoachDrawer } from '@/components/blocks/CoachDrawer';
import { coachIsLive } from '@/lib/ai/coach';
import { portal, type CoachScope } from '@/lib/config';

type CoachProps = {
  scope: CoachScope;
  subject: string;
  params?: { regionId?: string; advisorId?: string; view?: string; page?: number };
};

/** The "Ask the coach" button for a page: preset questions from config, and whether a live model is connected. */
export function Coach({ scope, subject, params }: CoachProps) {
  return (
    <CoachDrawer
      scope={scope}
      subject={subject}
      params={params}
      presets={portal.coach.presets[scope]}
      live={coachIsLive()}
      maxQuestionChars={portal.coach.maxQuestionChars}
    />
  );
}
