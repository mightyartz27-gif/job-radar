import { fold } from './text.mjs';
// Skill id -> how ads word it. The site compares these with the skills in the profile.
export const SKILLS = {
  figma: /\bfigma\b/, 'design-systems': /\bdesign systems?\b|\bcomponent librar/, prototyping: /\bprototyp/, wireframes: /\bwireframe|\blow[- ]fidelity/, flows: /\buser (flows?|journeys?)\b|\bjourney map/,
  research: /\buser (research|interviews?)\b|\bnutzerforschung\b|\brecherche utilisateur\b/, usability: /\busability\b|\buser test/, interaction: /\binteraction design|\bmicro-?interactions?\b/, visual: /\bvisual design|\bhigh[- ]fidelity|\bhi-fi\b|\btypography\b/,
  mobile: /\b(ios|android|mobile apps?|mobile[- ]first)\b/, web: /\b(responsive|web apps?|web design|websites?)\b/, accessibility: /\baccessib|\bwcag\b|\ba11y\b|\bbarrierefrei/, ia: /\binformation architecture\b/, tokens: /\bdesign tokens?\b/,
  adobe: /\b(photoshop|illustrator|adobe (cc|creative)|creative suite)\b/, unity: /\bunity\b(?! of)/, unreal: /\bunreal\b|\bue[45]\b|\bumg\b/, blender: /\bblender\b/, illustration: /\billustration/, 'game-ui': /\bgame (ui|ux|interface)|\bhuds?\b/, gamification: /\bgamif|\blive ?ops\b|\bmonetis|\bmonetiz|\bin-app purchas/,
  'ai-tools': /\bai[- ](tools?|powered|native|first|assisted)|\bclaude\b|\bfigma make\b|\bmidjourney\b|\bllms?\b/, handoff: /\bhand-?off\b|\bwork(ing)? closely with (engineer|developer)|\bpartner with (engineer|product)/, 'html-css': /\bhtml\b|\bcss\b/,
  react: /\breact\b|\bfront-?end (code|development)|\bjavascript\b|\btypescript\b/, motion: /\bafter effects\b|\bmotion design|\bspine\b|\blottie\b|\brive\b/, webflow: /\bwebflow\b|\bframer\b/, data: /\ba\/b test|\bproduct analytics\b|\bamplitude\b|\bmixpanel\b|\bquantitative\b/,
  leadership: /\b(mentor|coach)(ing)?\b|\bpeople management\b|\bline manage|\bmanage a team\b/, workshops: /\bworkshops?\b|\bdesign sprints?\b/, service: /\bservice design|\bservice blueprint/
};
export const findSkills = text => { const f = fold(text); return Object.keys(SKILLS).filter(k => SKILLS[k].test(f)); };
