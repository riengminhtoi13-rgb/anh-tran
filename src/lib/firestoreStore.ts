import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AICharacter,
  EditorConfig,
  LessonAnalysis,
  ProjectStatus,
  QualityReport,
  QuizData,
  SceneItem,
  VideoProject,
} from '../types/studio';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export async function ensureTeacherProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || 'Giáo viên').slice(0, 120),
        email: (user.email || 'teacher@example.com').slice(0, 160),
        role: 'teacher',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (user.displayName || 'Giáo viên').slice(0, 120),
        email: (user.email || 'teacher@example.com').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapDocToProject(data: Record<string, any>): VideoProject {
  return {
    id: data.id,
    ownerId: data.ownerId,
    title: data.title,
    subject: data.subject,
    grade: data.grade,
    textbook: data.textbook,
    learningObjectives: data.learningObjectives || '',
    status: data.status || 'DRAFT',
    productionMode: data.productionMode || 'ECONOMY',
    rawContent: data.rawContent || '',
    settings: data.settings,
    editorConfig: data.editorConfig || {
      resolution: '1080p',
      includeIntro: true,
      includeOutro: true,
      watermarkText: '',
      musicTheme: 'calm_study',
      bgmVolume: 0.06,
      voiceVolume: 1.0,
    },
    analysis: data.analysis,
    scenes: Array.isArray(data.scenes) ? data.scenes : [],
    qualityReport: data.qualityReport,
    quiz: data.quiz,
    editHistory: Array.isArray(data.editHistory) ? data.editHistory : [],
    videoUrl: data.videoUrl,
    renderMode: data.renderMode,
    videoDurationSec: data.videoDurationSec,
    updatedAtMs: data.updatedAt?.toMillis?.() || Date.now(),
  };
}

export async function fetchUserProjects(uid: string): Promise<VideoProject[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToProject(d.data()));
  } catch {
    try {
      const qFallback = query(collection(db, path), where('ownerId', '==', uid), limit(30));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => mapDocToProject(d.data()))
        .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function saveProjectMetadata(uid: string, project: VideoProject): Promise<void> {
  const safeId = sanitizeId(project.id);
  const path = `projects/${safeId}`;
  try {
    const ref = doc(db, 'projects', safeId);
    const existing = await getDoc(ref);

    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        title: project.title.slice(0, 200),
        subject: project.subject.slice(0, 80),
        grade: project.grade,
        textbook: project.textbook.slice(0, 120),
        learningObjectives: (project.learningObjectives || '').slice(0, 2000),
        status: project.status,
        productionMode: project.productionMode,
        rawContent: project.rawContent.slice(0, 30000),
        settings: project.settings,
        editorConfig: project.editorConfig,
        ...(project.analysis ? { analysis: project.analysis } : {}),
        ...(project.scenes?.length ? { scenes: project.scenes.slice(0, 15) } : {}),
        ...(project.qualityReport ? { qualityReport: project.qualityReport } : {}),
        ...(project.quiz ? { quiz: project.quiz } : {}),
        ...(project.editHistory?.length ? { editHistory: project.editHistory.slice(-30) } : {}),
        ...(project.videoUrl ? { videoUrl: project.videoUrl.slice(0, 500) } : {}),
        ...(project.renderMode ? { renderMode: project.renderMode } : {}),
        ...(typeof project.videoDurationSec === 'number'
          ? { videoDurationSec: project.videoDurationSec }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: project.title.slice(0, 200),
        subject: project.subject.slice(0, 80),
        grade: project.grade,
        textbook: project.textbook.slice(0, 120),
        learningObjectives: (project.learningObjectives || '').slice(0, 2000),
        status: project.status,
        productionMode: project.productionMode,
        rawContent: project.rawContent.slice(0, 30000),
        settings: project.settings,
        editorConfig: project.editorConfig,
        editHistory: (project.editHistory || []).slice(-30),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProjectAnalysis(
  projectId: string,
  analysis: LessonAnalysis,
  status: ProjectStatus,
  editHistory: VideoProject['editHistory'] = [],
): Promise<void> {
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await updateDoc(doc(db, 'projects', safeId), {
      status,
      analysis,
      editHistory: (editHistory || []).slice(-30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectScenes(
  projectId: string,
  scenes: SceneItem[],
  status: ProjectStatus,
  editHistory: VideoProject['editHistory'] = [],
): Promise<void> {
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await updateDoc(doc(db, 'projects', safeId), {
      status,
      scenes: scenes.slice(0, 15),
      editHistory: (editHistory || []).slice(-30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectQualityReport(
  projectId: string,
  qualityReport: QualityReport,
  status: ProjectStatus,
  editHistory: VideoProject['editHistory'] = [],
): Promise<void> {
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await updateDoc(doc(db, 'projects', safeId), {
      status,
      qualityReport,
      editHistory: (editHistory || []).slice(-30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectVideoResult(
  projectId: string,
  scenes: SceneItem[],
  videoUrl: string,
  renderMode: 'veo_ai' | 'hybrid' | 'animated_video',
  videoDurationSec: number,
  editorConfig: EditorConfig,
  qualityReport?: QualityReport,
  editHistory: VideoProject['editHistory'] = [],
): Promise<void> {
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await updateDoc(doc(db, 'projects', safeId), {
      status: 'COMPLETED',
      scenes: scenes.slice(0, 15),
      videoUrl: videoUrl.slice(0, 500),
      renderMode,
      videoDurationSec,
      editorConfig,
      ...(qualityReport ? { qualityReport } : {}),
      editHistory: (editHistory || []).slice(-30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectQuiz(projectId: string, quiz: QuizData): Promise<void> {
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await updateDoc(doc(db, 'projects', safeId), {
      quiz,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectDoc(projectId: string): Promise<void> {
  const safeId = sanitizeId(projectId);
  const path = `projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserCharacters(uid: string): Promise<AICharacter[]> {
  const path = 'characters';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AICharacter);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCharacterDoc(uid: string, character: AICharacter): Promise<void> {
  const safeId = sanitizeId(character.id);
  const path = `characters/${safeId}`;
  try {
    const ref = doc(db, 'characters', safeId);
    const existing = await getDoc(ref);
    const payload = {
      name: character.name.slice(0, 80),
      roleType: character.roleType,
      appearance: character.appearance.slice(0, 600),
      faceDetails: (character.faceDetails || '').slice(0, 300),
      hairStyle: (character.hairStyle || '').slice(0, 200),
      outfit: character.outfit.slice(0, 300),
      signatureColor: (character.signatureColor || '#3B82F6').slice(0, 60),
      personality: (character.personality || '').slice(0, 300),
      expressionStyle: (character.expressionStyle || '').slice(0, 300),
      voicePreset: character.voicePreset,
      avatarUrl: (character.avatarUrl || '').slice(0, 500),
      referenceSheetUrl: (character.referenceSheetUrl || '').slice(0, 500),
      consistencyPrompt: (character.consistencyPrompt || '').slice(0, 1200),
      styleTag: (character.styleTag || '').slice(0, 160),
    };

    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCharacterDoc(characterId: string): Promise<void> {
  const safeId = sanitizeId(characterId);
  const path = `characters/${safeId}`;
  try {
    await deleteDoc(doc(db, 'characters', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
