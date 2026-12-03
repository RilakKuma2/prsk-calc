import React, { useState, useEffect, useMemo, useRef } from 'react';
import MySekaiTable from './MySekaiTable';
import AllSongsTable from './AllSongsTable';
import SkillPushControl from './common/SkillPushControl';
import { mySekaiTableData, powerColumnThresholds, scoreRowKeys } from '../data/mySekaiTableData';
import { EventCalculator, LiveType, EventType } from 'sekai-calculator';
import {
  getMusicMetaSync,
  getMusicMetas,
  preloadMiniMusicMetas,
  preloadMusicMetasWhenIdle,
  searchSongOptionsSync,
} from '../utils/dataLoader';
import { InputTableWrapper, InputRow } from './common/InputComponents';
import { calculateAutoLiveResult, calculateScoreRange } from '../utils/calculator';
import { calculateNoteScore } from '../utils/noteScoreClient';
import { useTranslation } from '../contexts/LanguageContext';
import {
  AUTO_ENERGY_OPTIONS,
  calculateMySekaiEnergyScore,
  getEventPointMultiplier,
  normalizeAutoEnergy,
} from '../utils/autoEnergy';
import { numberOrDefault } from '../utils/numbers';
import { getDeckSkillRanges } from '../utils/deckUtils';
import {
  POWER_AUTO_SONG_OPTIONS,
  getPowerAutoSong,
} from '../utils/powerAutoSongs';
import CustomSelectDropdown from './common/CustomSelectDropdown';
import { useUiText } from '../utils/uiText';

const LOST_AND_FOUND_ID = 226;
const ENVY_REFRESH_GAUGE = 0.199818182;
const MY_SEKAI_1PERCENT_STAMINA = 94.3;

const hasInputValue = value => value !== undefined && value !== null && value !== '';
const toInputString = value => hasInputValue(value) ? String(value) : '';
const deckPowerInput = deck => hasInputValue(deck?.totalPower) ? String(Number(deck.totalPower) / 10000) : '';

const DEFAULT_FIRE_COUNTS = {
  loAndFound: 5,
  envy: 5,
  omakase: 5,
  creationMyth: 1,
  mySekai: 1,
  custom: 5,
};

const EMPTY_DETAILED_SKILLS = Object.freeze({
  encore: '',
  member1: '',
  member2: '',
  member3: '',
  member4: '',
});

const InternalValueCalculator = ({ t, onClose, onApply, isComparisonMode, isDetailedInput, autoDeck, onUpdateAutoDeck }) => {
  // Initialize with autoDeck skill values (empty string if not set)
  const initialSkills = [
    toInputString(autoDeck?.skillLeader),
    toInputString(autoDeck?.skillMember2),
    toInputString(autoDeck?.skillMember3),
    toInputString(autoDeck?.skillMember4),
    toInputString(autoDeck?.skillMember5)
  ];

  const [skills, setSkills] = useState(initialSkills);
  const popoverRef = useRef(null);

  // Default placeholders: leader 120, others 100
  const placeholders = ['120', '100', '100', '100', '100'];

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        onClose();
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, [onClose]);

  const updateSkill = (index, val) => {
    let newValue = val;
    if (val !== '' && parseFloat(val) > 160) {
      newValue = '160';
    }
    const newSkills = [...skills];
    newSkills[index] = newValue;
    setSkills(newSkills);

    // Sync with autoDeck
    if (onUpdateAutoDeck) {
      const keys = ['skillLeader', 'skillMember2', 'skillMember3', 'skillMember4', 'skillMember5'];
      onUpdateAutoDeck(keys[index], newValue === '' ? '' : Number(newValue));
    }
  };

  const calculateResult = () => {
    // Use placeholder value if field is empty
    const getValue = (index) => {
      const val = skills[index];
      return val === '' ? parseFloat(placeholders[index]) : (parseFloat(val) || 0);
    };

    const leader = getValue(0);
    const others = getValue(1) + getValue(2) + getValue(3) + getValue(4);
    const res = leader + others * 0.2;
    return parseFloat(res.toFixed(2));
  };

  const result = calculateResult();

  const handleApply = (res, target) => {
    // Floor to nearest 10
    const rounded = Math.floor(res / 10) * 10;
    onApply(rounded, target);
  };

  return (
    <div
      ref={popoverRef}
      className={`
        z-50 bg-white rounded-xl shadow-2xl border border-gray-200 p-4 w-60 text-left font-bold
        absolute top-full left-4 mt-1
        md:left-12
      `}
      onClick={e => e.stopPropagation()}
    >
      <div className="flex justify-end items-center mb-1">
        <button onClick={(e) => { e.preventDefault(); onClose(); }} className="text-gray-400 hover:text-gray-600 font-bold px-1 text-xs">X</button>
      </div>

      <div className="space-y-1 mb-2">
        <div className="flex items-center justify-center gap-3">
          <span className="text-sm font-bold text-pink-500">{t('power.calc_leader')}</span>
          <div className="flex items-center">
            <input
              type="number"
              className="w-16 text-center border rounded p-0 text-sm"
              value={skills[0]}
              placeholder={placeholders[0]}
              onChange={e => updateSkill(0, e.target.value)}
              onFocus={e => e.target.select()}
              onClick={e => e.stopPropagation()}
            />
            <span className="text-xs text-gray-500 ml-1 font-bold">%</span>
          </div>
        </div>
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center justify-center gap-3">
            <span className="text-sm text-gray-600">{t('power.calc_sub')} {i}</span>
            <div className="flex items-center">
              <input
                type="number"
                className="w-16 text-center border rounded p-0 text-sm"
                value={skills[i]}
                placeholder={placeholders[i]}
                onChange={e => updateSkill(i, e.target.value)}
                onFocus={e => e.target.select()}
                onClick={e => e.stopPropagation()}
              />
              <span className="text-xs text-gray-500 ml-1 font-bold">%</span>
            </div>
          </div>
        ))}
      </div>
      <div className="bg-gray-50 p-1 rounded text-center mb-2">
        <span className="text-xs text-gray-600 mr-2">{t('power.calc_result')}:</span>
        <span className="font-bold text-base text-blue-600">{result}%</span>
      </div>

      <div className="text-[10px] text-red-500 font-bold mb-2 whitespace-pre-wrap leading-tight text-center">
        {t('power.calc_guide_warning')}
      </div>

      {!isDetailedInput && (
        <div className="flex gap-2">
          {isComparisonMode ? (
            <>
              <button
                onClick={() => handleApply(result, 'A')}
                className="flex-1 bg-blue-500 text-white py-0.5 rounded hover:bg-blue-600 text-xs font-bold"
              >
                Apply A ({Math.floor(result / 10) * 10})
              </button>
              <button
                onClick={() => handleApply(result, 'B')}
                className="flex-1 bg-red-500 text-white py-0.5 rounded hover:bg-red-600 text-xs font-bold"
              >
                Apply B ({Math.floor(result / 10) * 10})
              </button>
            </>
          ) : (
            <button
              onClick={() => handleApply(result)}
              className="w-full bg-purple-500 text-white py-1 rounded hover:bg-purple-600 font-bold text-xs"
            >
              {t('power.calc_apply')} ({Math.floor(result / 10) * 10})
            </button>
          )}
        </div>
      )}
    </div>
  );
};

const PowerTab = ({ surveyData, setSurveyData, hideInputs = false, isActive = true }) => {
  const { t, language } = useTranslation();
  const tx = useUiText();
  const skillPush = surveyData.skillPush === true;
  const firstPick = surveyData.eventFirstPick === true;
  const storedDelayMs = surveyData.eventSkillFeverDelayMs ?? '';
  const effectiveDelayMs = storedDelayMs === '' ? 200 : Number(storedDelayMs);
  const skillFeverDelayMs = firstPick ? 0 : Math.max(0, Math.min(30000, Number.isFinite(effectiveDelayMs) ? effectiveDelayMs : 200));

  // Comparison Mode State
  const isComparisonMode = surveyData.isComparisonMode || false;
  const setIsComparisonMode = (val) => setSurveyData(prev => ({ ...prev, isComparisonMode: typeof val === 'function' ? val(prev.isComparisonMode || false) : val }));

  const powerB = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck2
    ? deckPowerInput(surveyData.unifiedDecks.deck2)
    : toInputString(surveyData.powerB);
  const setPowerB = (val) => setSurveyData(prev => ({ ...prev, powerB: typeof val === 'function' ? val(toInputString(prev.powerB)) : val }));

  const effiB = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck2
    ? toInputString(surveyData.unifiedDecks.deck2.eventBonus)
    : toInputString(surveyData.effiB);
  const setEffiB = (val) => setSurveyData(prev => ({ ...prev, effiB: typeof val === 'function' ? val(toInputString(prev.effiB)) : val }));

  const internalValueB = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck2
    ? toInputString(surveyData.unifiedDecks.deck2.internalValue)
    : toInputString(surveyData.internalValueB);
  const setInternalValueB = (val) => setSurveyData(prev => ({ ...prev, internalValueB: typeof val === 'function' ? val(toInputString(prev.internalValueB)) : val }));

  // Main State
  const power = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck1 
    ? deckPowerInput(surveyData.unifiedDecks.deck1)
    : toInputString(surveyData.power);
  const setPower = (val) => setSurveyData(prev => ({ ...prev, power: typeof val === 'function' ? val(toInputString(prev.power)) : val }));

  const effi = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck1 
    ? toInputString(surveyData.unifiedDecks.deck1.eventBonus)
    : toInputString(surveyData.effi);
  const setEffi = (val) => setSurveyData(prev => ({ ...prev, effi: typeof val === 'function' ? val(toInputString(prev.effi)) : val }));

  const internalValue = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck1 
    ? toInputString(surveyData.unifiedDecks.deck1.internalValue)
    : toInputString(surveyData.internalValue);
  const setInternalValue = (val) => setSurveyData(prev => ({ ...prev, internalValue: typeof val === 'function' ? val(toInputString(prev.internalValue)) : val }));

  const [showMySekaiTable, setShowMySekaiTable] = useState(false);
  // null | 'multi' | 'solo' — 두 버튼이 같은 전곡 점수표를 라이브 종류만 바꿔 연다.
  const [allSongsTableMode, setAllSongsTableMode] = useState(null);
  const toggleAllSongsTable = (mode) => setAllSongsTableMode(current => (current === mode ? null : mode));
  const isSoloTable = allSongsTableMode === 'solo';
  const soloDeckNum = hideInputs && isComparisonMode ? 1 : (surveyData.activeDeckNum || 1);
  const soloDeck = surveyData.unifiedDecks?.[`deck${soloDeckNum}`] ?? surveyData.autoDeck;
  const autoDeckA = hideInputs ? soloDeck : surveyData.autoDeck;
  const autoDeckB = surveyData.unifiedDecks?.deck2;
  const soloSkills = useMemo(() => getDeckSkillRanges(soloDeck), [soloDeck]);
  const soloPower = (hideInputs && soloDeck ? deckPowerInput(soloDeck) : power) || '29.3231';
  const soloEffi = (hideInputs && soloDeck ? toInputString(soloDeck.eventBonus) : effi) || '250';
  const [musicMetasLoadVersion, setMusicMetasLoadVersion] = useState(0);

  // Detailed Input State
  const isDetailedInput = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck1
    ? Boolean(surveyData.unifiedDecks.deck1.isDetailedInput)
    : Boolean(surveyData.isDetailedInput);
  const setIsDetailedInput = (val) => setSurveyData(prev => ({ ...prev, isDetailedInput: typeof val === 'function' ? val(prev.isDetailedInput || false) : val }));

  const detailedSkills = hideInputs && isComparisonMode && surveyData.unifiedDecks?.deck1
    ? (surveyData.unifiedDecks.deck1.detailedSkills || EMPTY_DETAILED_SKILLS)
    : (surveyData.detailedSkills || EMPTY_DETAILED_SKILLS);
  const setDetailedSkills = (val) => setSurveyData(prev => ({ ...prev, detailedSkills: typeof val === 'function' ? val(prev.detailedSkills || { encore: '', member1: '', member2: '', member3: '', member4: '' }) : val }));

  const detailedSkillsB = surveyData.detailedSkillsB || EMPTY_DETAILED_SKILLS;
  const setDetailedSkillsB = (val) => setSurveyData(prev => ({ ...prev, detailedSkillsB: typeof val === 'function' ? val(prev.detailedSkillsB || { encore: '', member1: '', member2: '', member3: '', member4: '' }) : val }));

  useEffect(() => {
    if (!isActive || musicMetasLoadVersion > 0) return;
    let cancelled = false;
    preloadMiniMusicMetas().then(() => {
      if (!cancelled) {
        setMusicMetasLoadVersion(version => version + 1);
        preloadMusicMetasWhenIdle();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isActive, musicMetasLoadVersion]);

  const [showCalculator, setShowCalculator] = useState(false);

  const handleCalculatorApply = (val, target) => {
    if (target === 'B') {
      setInternalValueB(val.toString());
    } else {
      setInternalValue(val.toString());
    }
  };

  const fireCounts = useMemo(() => ({
    ...DEFAULT_FIRE_COUNTS,
    ...(surveyData.fireCounts || {}),
  }), [surveyData.fireCounts]);
  const setFireCounts = (val) => setSurveyData(prev => ({
    ...prev,
    fireCounts: typeof val === 'function'
      ? val({ ...DEFAULT_FIRE_COUNTS, ...(prev.fireCounts || {}) })
      : val,
  }));
  const selectedPowerAutoSong = getPowerAutoSong(surveyData.powerAutoSong);
  const mySekaiEnergy = normalizeAutoEnergy(fireCounts.mySekai);

  const setSelectedPowerAutoSong = (key) => {
    const nextSong = getPowerAutoSong(key);
    setSurveyData(prev => ({
      ...prev,
      powerAutoSong: nextSong.key,
    }));
  };

  const [multiEff, setMultiEff] = useState(0);
  const [soloEff, setSoloEff] = useState(0);
  const [autoEff, setAutoEff] = useState(0);
  const [mySekaiScore, setMySekaiScore] = useState('N/A');
  const [nextMySekaiOptions, setNextMySekaiOptions] = useState(null);
  // Removed mySekaiEP state

  // Scores now hold objects { min, max }
  const [loAndFoundScore, setLoAndFoundScore] = useState({ min: 0, max: 0 });
  const [envyScore, setEnvyScore] = useState({ min: 0, max: 0 });
  const [envy10FireScore, setEnvy10FireScore] = useState({ min: 0, max: 0 });
  const [creationMythScore, setCreationMythScore] = useState({ min: 0, max: 0 });
  const [omakaseScore, setOmakaseScore] = useState({ min: 0, max: 0 });
  const [customScore, setCustomScore] = useState({ min: 0, max: 0 });

  // Deck B Scores
  const [loAndFoundScoreB, setLoAndFoundScoreB] = useState({ min: 0, max: 0 });
  const [envyScoreB, setEnvyScoreB] = useState({ min: 0, max: 0 });
  const [envy10FireScoreB, setEnvy10FireScoreB] = useState({ min: 0, max: 0 });
  const [creationMythScoreB, setCreationMythScoreB] = useState({ min: 0, max: 0 });
  const [omakaseScoreB, setOmakaseScoreB] = useState({ min: 0, max: 0 });
  const [mySekaiScoreB, setMySekaiScoreB] = useState('N/A');
  const [nextMySekaiOptionsB, setNextMySekaiOptionsB] = useState(null);
  const [customScoreB, setCustomScoreB] = useState({ min: 0, max: 0 });

  // Search State
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedSong, setSelectedSong] = useState(null);
  const [searchDifficulty, setSearchDifficulty] = useState('master');
  const [isDropdownVisible, setIsDropdownVisible] = useState(false);
  const searchContainerRef = useRef(null);

  // Click Outside Effect for Search
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setIsDropdownVisible(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Search Effect
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setSearchResults(searchSongOptionsSync(searchQuery, language, 5));
    setIsDropdownVisible(true);
  }, [searchQuery, language]);


  // Helper to get skills array based on input mode
  // Returns [Leader, M2, M3, M4, M5]
  const getSkillsArray = (isDetailed, skillsDetail, simpleVal) => {
    if (isDetailed) {
      const getVal = (v) => (v === '' || v === null || v === undefined) ? 200 : (parseFloat(v) || 0);
      return [
        getVal(skillsDetail.encore),
        getVal(skillsDetail.member1),
        getVal(skillsDetail.member2),
        getVal(skillsDetail.member3),
        getVal(skillsDetail.member4)
      ];
    } else {
      const val = simpleVal === '' ? 200 : (parseFloat(simpleVal) || 0);
      return [val, val, val, val, val];
    }
  };

  const calculateAverage = (skillsDetail) => {
    const getVal = (v) => (v === '' || v === null || v === undefined) ? 200 : (parseFloat(v) || 0);
    const values = [
      getVal(skillsDetail.encore),
      getVal(skillsDetail.member1),
      getVal(skillsDetail.member2),
      getVal(skillsDetail.member3),
      getVal(skillsDetail.member4)
    ];
    const sum = values.reduce((a, b) => a + b, 0);
    return Math.round((sum / 5) * 10) / 10;
  };

  const handleSelectSong = (song) => {
    setSelectedSong(song);
    setSearchQuery(language === 'ko' ? song.name : song.title_jp);
    setSearchResults([]);
    setIsDropdownVisible(false);
  };

  useEffect(() => {
    if (!isActive || !selectedSong || getMusicMetaSync(selectedSong.id, searchDifficulty)) return undefined;

    let cancelled = false;
    getMusicMetas().then(() => {
      if (!cancelled) setMusicMetasLoadVersion(version => version + 1);
    });

    return () => {
      cancelled = true;
    };
  }, [isActive, selectedSong, searchDifficulty]);

  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    const autoMusicMeta = getMusicMetaSync(selectedPowerAutoSong.songId, selectedPowerAutoSong.difficulty);
    const inputsList = [
      {
        p: power, e: effi, i: internalValue, skills: detailedSkills, autoDeck: autoDeckA,
        setLo: setLoAndFoundScore, setEn: setEnvyScore, setOm: setOmakaseScore, setCr: setCreationMythScore, setMs: setMySekaiScore, setNextMs: setNextMySekaiOptions, setCust: setCustomScore, setEn10: setEnvy10FireScore,
        calcEff: true
      }
    ];

    if (isComparisonMode) {
      inputsList.push({
        p: powerB, e: effiB, i: internalValueB, skills: detailedSkillsB, autoDeck: autoDeckB,
        setLo: setLoAndFoundScoreB, setEn: setEnvyScoreB, setOm: setOmakaseScoreB, setCr: setCreationMythScoreB, setMs: setMySekaiScoreB, setNextMs: setNextMySekaiOptionsB, setCust: setCustomScoreB, setEn10: setEnvy10FireScoreB,
        calcEff: false
      });
    }

    inputsList.forEach(({ p, e, i, skills, autoDeck, setLo, setEn, setOm, setCr, setMs, setNextMs, setCust, setEn10, calcEff }) => {
      // Logic for defaulting:
      // If p, e, or i are empty strings, fallback to the deck's auto/saved values.
      // We need to know if we are processing A or B (calcEff is true for A, false for B)

      let defaultPower = '29.3231';
      let defaultEffi = '250';
      let defaultInternal = '200';

      const deckForDefaults = calcEff
        ? (isComparisonMode ? surveyData.unifiedDecks?.deck1 : surveyData.autoDeck)
        : surveyData.unifiedDecks?.deck2;

      if (deckForDefaults) {
        defaultPower = (deckForDefaults.totalPower !== undefined && deckForDefaults.totalPower !== null && deckForDefaults.totalPower !== '')
          ? String(deckForDefaults.totalPower / 10000)
          : '29.3231';
        defaultEffi = (deckForDefaults.eventBonus !== undefined && deckForDefaults.eventBonus !== null && deckForDefaults.eventBonus !== '')
          ? String(deckForDefaults.eventBonus)
          : '250';

        const leader = numberOrDefault(deckForDefaults.skillLeader, 120);
        const m2 = numberOrDefault(deckForDefaults.skillMember2, 100);
        const m3 = numberOrDefault(deckForDefaults.skillMember3, 100);
        const m4 = numberOrDefault(deckForDefaults.skillMember4, 100);
        const m5 = numberOrDefault(deckForDefaults.skillMember5, 100);
        defaultInternal = String(Math.floor((leader + (m2 + m3 + m4 + m5) * 0.2) / 10) * 10);
      }

      const powerVal = parseFloat((p === '' ? defaultPower : p) || '29.3231');
      const effiVal = numberOrDefault(e, numberOrDefault(defaultEffi, 250));

      // For Internal Value, getSkillsArray uses 'i' directly.
      // We pass the defaulted 'i' instead.
      const iVal = i === '' ? defaultInternal : i;

      const skillsArray = getSkillsArray(isDetailedInput, skills, iVal);

      // Helper functions for score calculation
      const getScoreRange = (pVal, skillsArr, songId, difficulty, liveType, fireCount, { maxSkills, eventBonus = effiVal } = {}) => {
        try {
          const input = {
            songId: songId,
            difficulty: difficulty,
            totalPower: pVal * 10000,
            skillLeader: skillsArr[0],
            skillMember2: skillsArr[1],
            skillMember3: skillsArr[2],
            skillMember4: skillsArr[3],
            skillMember5: skillsArr[4],
            skillPush,
            maxSkills,
          };

          const result = calculateScoreRange(input, liveType);
          if (!result) return { min: 0, max: 0 };

          const musicMeta = getMusicMetaSync(songId, difficulty);
          if (!musicMeta) return { min: 0, max: 0 };

          const multiplier = getEventPointMultiplier(fireCount);

          const minEP = EventCalculator.getEventPoint(
            liveType,
            EventType.MARATHON,
            result.min,
            musicMeta.event_rate,
            eventBonus,
            multiplier
          );

          const maxEP = EventCalculator.getEventPoint(
            liveType,
            EventType.MARATHON,
            result.max,
            musicMeta.event_rate,
            eventBonus,
            multiplier
          );

          return { min: minEP, max: maxEP };

        } catch (e) {
          console.error(e);
          return { min: 0, max: 0 };
        }
      };

      // Main event estimates use the same per-note accumulation as the game-like engine.
      // One Envy calculation supplies both the selected energy and 10-energy results.
      const calculateMainSong = (songId, difficulty, targets) => {
        targets.forEach(([setScore]) => setScore({ pending: true }));
        const input = {
          songId, difficulty, totalPower: powerVal * 10000,
          skillLeader: skillsArray[0], skillMember2: skillsArray[1],
          skillMember3: skillsArray[2], skillMember4: skillsArray[3], skillMember5: skillsArray[4], skillPush, skillFeverDelayMs,
        };
        calculateNoteScore(input, 'multi', { signal: controller.signal, priority: 20 })
          .then(result => {
            if (controller.signal.aborted) return;
            const meta = getMusicMetaSync(songId, difficulty);
            if (!meta) throw new Error('Missing event rate');
            targets.forEach(([setScore, fireCount]) => {
              const toEventPoint = score => EventCalculator.getEventPoint(
                LiveType.MULTI, EventType.MARATHON, score, meta.event_rate, effiVal, getEventPointMultiplier(fireCount)
              );
              setScore({ min: toEventPoint(result.min), max: toEventPoint(result.max) });
            });
          })
          .catch(() => {
            if (!controller.signal.aborted) targets.forEach(([setScore]) => setScore({ noteError: true }));
          });
      };
      calculateMainSong(LOST_AND_FOUND_ID, 'hard', [[setLo, fireCounts.loAndFound]]);
      calculateMainSong(74, 'expert', [[setEn, fireCounts.envy], [setEn10, 10]]);

      // 3. Omakase (ID 572, Master, Multi)
      setOm(getScoreRange(powerVal, skillsArray, 572, 'master', LiveType.MULTI, fireCounts.omakase));

      const autoScoreDeck = hideInputs && autoDeck ? autoDeck : {
        ...autoDeck,
        totalPower: Math.round(powerVal * 10000),
        eventBonus: numberOrDefault(e, numberOrDefault(autoDeck?.eventBonus, 250)),
      };
      const autoResult = calculateAutoLiveResult(autoMusicMeta, autoScoreDeck, fireCounts.creationMyth);
      setCr({ min: autoResult?.minEventPoint ?? 0, max: autoResult?.maxEventPoint ?? 0 });

      // 5. Custom Song
      if (selectedSong) {
        setCust(getScoreRange(powerVal, skillsArray, selectedSong.id, searchDifficulty, LiveType.MULTI, fireCounts.custom ?? 5));
      } else {
        setCust({ min: 0, max: 0 });
      }

      if (calcEff) {
        // Calculate Efficiencies (Only for A)
        const loAndFoundPlus1 = getScoreRange(powerVal + 1, skillsArray, LOST_AND_FOUND_ID, 'hard', LiveType.MULTI, 5);
        const autoBase = calculateAutoLiveResult(autoMusicMeta, autoScoreDeck, 1)?.minEventPoint ?? 0;
        const autoPlus1 = calculateAutoLiveResult(autoMusicMeta, {
          ...autoScoreDeck, totalPower: numberOrDefault(autoScoreDeck.totalPower, 293231) + 10000,
        }, 1)?.minEventPoint ?? 0;
        const soloPowerVal = numberOrDefault(soloPower, 29.3231);
        const soloEffiVal = numberOrDefault(soloEffi, 250);
        const getSoloAppendRange = pVal => getScoreRange(pVal, soloSkills.min, 488, 'append', LiveType.SOLO, 1, {
          maxSkills: soloSkills.max,
          eventBonus: soloEffiVal,
        });
        const appendPlus1 = getSoloAppendRange(soloPowerVal + 1);

        const loAndFoundBase = getScoreRange(powerVal, skillsArray, LOST_AND_FOUND_ID, 'hard', LiveType.MULTI, 5);
        const appendBase = getSoloAppendRange(soloPowerVal);

        let newMultiEff = 0;
        if (loAndFoundBase.max > 0) {
          newMultiEff = (100 + effiVal) * (loAndFoundPlus1.max / loAndFoundBase.max - 1);
        }
        setMultiEff(newMultiEff);

        let newAutoEff = 0;
        if (autoBase > 0) {
          newAutoEff = (100 + numberOrDefault(autoScoreDeck.eventBonus, 250)) * (autoPlus1 / autoBase - 1);
        }
        setAutoEff(newAutoEff);

        let newSoloEff = 0;
        if (appendBase.max > 0) {
          newSoloEff = (100 + soloEffiVal) * (appendPlus1.max / appendBase.max - 1);
        }
        setSoloEff(newSoloEff);
      }

      // MySekai Score Logic
      let highestPossibleScore = "N/A";
      let columnIndex = -1;
      if (powerVal >= 0) {
        for (let j = powerColumnThresholds.length - 1; j >= 0; j--) {
          if (powerColumnThresholds[j] <= powerVal) {
            columnIndex = j;
            break;
          }
        }
      }

      if (columnIndex !== -1) {
        for (let i = scoreRowKeys.length - 1; i >= 0; i--) {
          const currentScoreRow = scoreRowKeys[i];
          const requiredEffiForThisScore =
            mySekaiTableData[currentScoreRow][columnIndex];
          if (
            requiredEffiForThisScore !== null &&
            effiVal >= requiredEffiForThisScore
          ) {
            highestPossibleScore = currentScoreRow;
            break;
          }
        }
      }
      setMs(highestPossibleScore);

      // Calculate next score options for both decks
      if (highestPossibleScore !== "N/A") {
        const currentScoreIdx = scoreRowKeys.indexOf(highestPossibleScore);
        if (currentScoreIdx < scoreRowKeys.length - 1) {
          const nextScore = scoreRowKeys[currentScoreIdx + 1];

          // Option 1: Keep power, increase effi
          const effiNeededSamePower = mySekaiTableData[nextScore][columnIndex];

          // Option 2: Increase power by one step
          let effiNeededNextPower = null;
          let nextPowerThreshold = null;
          if (columnIndex < powerColumnThresholds.length - 1) {
            nextPowerThreshold = powerColumnThresholds[columnIndex + 1];
            effiNeededNextPower = mySekaiTableData[nextScore][columnIndex + 1];
          }

          setNextMs({
            nextScore,
            option1: effiNeededSamePower !== null ? { power: powerColumnThresholds[columnIndex], effi: effiNeededSamePower } : null,
            option2: effiNeededNextPower !== null ? { power: nextPowerThreshold, effi: effiNeededNextPower } : null
          });
        } else {
          setNextMs(null);
        }
      } else {
        setNextMs(null);
      }
    });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, power, effi, internalValue, isDetailedInput, detailedSkills, detailedSkillsB, fireCounts, isComparisonMode, powerB, effiB, internalValueB, selectedSong, selectedPowerAutoSong, searchDifficulty, musicMetasLoadVersion, skillPush, skillFeverDelayMs, soloPower, soloEffi, soloSkills, autoDeckA, autoDeckB, hideInputs]);

  const handleDetailedChange = (key, value) => {
    const val = parseInt(value) || 0;
    const clamped = val > 288 ? '288' : value;
    const newSkills = { ...detailedSkills, [key]: clamped };
    setDetailedSkills(newSkills);

    // In VS mode with hideInputs, also update deck1.detailedSkills to prevent useEffect from reverting
    if (hideInputs && isComparisonMode) {
      setSurveyData(prev => ({
        ...prev,
        unifiedDecks: {
          ...prev.unifiedDecks,
          deck1: {
            ...prev.unifiedDecks?.deck1,
            detailedSkills: newSkills
          }
        },
        detailedSkills: newSkills
      }));
    }
  };

  const handleDetailedChangeB = (key, value) => {
    const val = parseInt(value) || 0;
    const clamped = val > 288 ? '288' : value;
    const newSkills = { ...detailedSkillsB, [key]: clamped };
    setDetailedSkillsB(newSkills);

    // In VS mode with hideInputs, also update deck2.detailedSkills
    if (hideInputs && isComparisonMode) {
      setSurveyData(prev => ({
        ...prev,
        unifiedDecks: {
          ...prev.unifiedDecks,
          deck2: {
            ...prev.unifiedDecks?.deck2,
            detailedSkills: newSkills
          }
        },
        detailedSkillsB: newSkills
      }));
    }
  };

  const handleFireChange = (key, value) => {
    setFireCounts(prev => ({ ...prev, [key]: parseInt(value) }));
  };

  const renderScore = (scoreObj, forceSingle = false) => {
    if (scoreObj === 'N/A') return 'N/A';
    if (scoreObj?.pending) return t('power.note_calculating');
    if (scoreObj?.noteError) return t('power.note_failed');
    if (isDetailedInput && !forceSingle) {
      if (isComparisonMode) {
        return (
          <>
            {scoreObj.min.toLocaleString()}
            <br />
            ~{scoreObj.max.toLocaleString()}
          </>
        );
      }
      return `${scoreObj.min.toLocaleString()} ~ ${scoreObj.max.toLocaleString()}`;
    } else {
      return scoreObj.max.toLocaleString();
    }
  };

  const renderDiff = (currentScore, otherScore, scoreKey = 'max') => {
    if (!isComparisonMode || !currentScore || !otherScore) return null;
    const current = currentScore[scoreKey];
    const other = otherScore[scoreKey];

    if (other === 0) return null;

    if (current > other) {
      const diffPercent = ((current - other) / other * 100).toFixed(1);
      return (
        <div className="text-[10px] text-red-500 font-bold leading-none mt-0.5">
          (+{diffPercent}%)
        </div>
      );
    }
    return null;
  };

  const renderFireSelect = (key, minStart = 0, ariaLabel = t('power.fire')) => {
    const options = minStart === 1
      ? AUTO_ENERGY_OPTIONS
      : [0, ...AUTO_ENERGY_OPTIONS];
    return (
      <CustomSelectDropdown
        ariaLabel={ariaLabel}
        value={fireCounts[key]}
        options={options.map(num => ({ value: num, label: String(num) }))}
        onChange={(value) => handleFireChange(key, value)}
        className="mx-auto"
        buttonClassName="h-8 min-w-[64px] px-2 text-sm"
      />
    );
  };

  const handleDetailedInputToggle = () => {
    const newValue = !isDetailedInput;
    setIsDetailedInput(newValue);

    // In VS mode with hideInputs, also update deck1.isDetailedInput to prevent useEffect from reverting
    if (hideInputs && isComparisonMode) {
      setSurveyData(prev => ({
        ...prev,
        unifiedDecks: {
          ...prev.unifiedDecks,
          deck1: {
            ...prev.unifiedDecks?.deck1,
            isDetailedInput: newValue
          }
        },
        isDetailedInput: newValue
      }));
    }
  };

  const checkboxElement = (
    <div style={{
      marginBottom: '15px',
      marginTop: isComparisonMode ? '25px' : '-20px',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      gap: '8px'
    }}>
      <button
        onClick={(e) => { e.preventDefault(); handleDetailedInputToggle(); }}
        className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${isDetailedInput
          ? 'bg-purple-100 text-purple-700 border-purple-300'
          : 'bg-white text-gray-400 border-gray-200 hover:bg-gray-50'
          }`}
      >
        {t('power.detailed_input_room') || '방 실효치 상세 입력'}
      </button>
    </div >
  );

  const renderDetailedGrid = (skills, onChangeHandler, labelSuffix = "") => {
    const isWarningValue = (val) => {
      const num = parseFloat(val);
      return num >= 100 && num <= 160;
    };

    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', textAlign: 'center' }}>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={{ fontSize: '12px', display: 'block', marginBottom: '2px' }}>
            {t('power.encore')}
            {labelSuffix && <span className="text-[10px] text-gray-400 ml-1">{labelSuffix}</span>}
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type="number"
              value={skills.encore}
              onChange={(e) => onChangeHandler('encore', e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder="200"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                textAlign: 'center',
                color: isWarningValue(skills.encore) ? '#dc2626' : undefined,
                fontWeight: isWarningValue(skills.encore) ? 'bold' : undefined
              }}
            />
            {isWarningValue(skills.encore) && (
              <span style={{
                position: 'absolute',
                left: '50%',
                marginLeft: '2.5ch',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#dc2626',
                fontWeight: 'bold',
                pointerEvents: 'none'
              }}>(?)</span>
            )}
          </div>
        </div>
        {['member1', 'member2', 'member3', 'member4'].map((memberKey, idx) => (
          <div key={memberKey}>
            <label style={{ fontSize: '12px', display: 'block', marginBottom: '2px' }}>{t(`power.member_${idx + 1}`)}</label>
            <div style={{ position: 'relative' }}>
              <input
                type="number"
                value={skills[memberKey]}
                onChange={(e) => onChangeHandler(memberKey, e.target.value)}
                onFocus={(e) => e.target.select()}
                placeholder="200"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  textAlign: 'center',
                  color: isWarningValue(skills[memberKey]) ? '#dc2626' : undefined,
                  fontWeight: isWarningValue(skills[memberKey]) ? 'bold' : undefined
                }}
              />
              {isWarningValue(skills[memberKey]) && (
                <span style={{
                  position: 'absolute',
                  left: '50%',
                  marginLeft: '2.5ch',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#dc2626',
                  fontWeight: 'bold',
                  pointerEvents: 'none'
                }}>(?)</span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const detailedGridElement = (
    <div style={{ marginBottom: '20px', padding: '10px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
      {isComparisonMode ? (
        <div className="flex gap-4">
          <div className="flex-1 border-r border-gray-200 pr-2">
            <div className="text-center mb-2 font-bold text-blue-500 text-xs">Deck A</div>
            {renderDetailedGrid(detailedSkills, handleDetailedChange)}
          </div>
          <div className="flex-1 pl-2">
            <div className="text-center mb-2 font-bold text-red-500 text-xs">Deck B</div>
            {renderDetailedGrid(detailedSkillsB, handleDetailedChangeB)}
          </div>
        </div>
      ) : (
        renderDetailedGrid(detailedSkills, handleDetailedChange)
      )}
      <div className="text-red-600 text-xs text-center font-bold whitespace-pre-line my-0">
        {t('power.detailed_input_guide')}
      </div>
    </div>
  );

  const descriptionElement = (
    <p style={{ fontSize: '12px', color: '#666', marginTop: '-10px', marginBottom: '10px', whiteSpace: 'pre-line' }}>
      {isDetailedInput
        ? t('power.desc_detailed')
        : t('power.desc_simple')
      }
    </p>
  );



  // Helper to calculate defaults from deck data
  const getDeckDefaults = (deck) => {
    if (!deck) return { power: '29.3231', effi: '250', internal: '200' };

    // Auto Internal Value
    const leader = numberOrDefault(deck.skillLeader, 120);
    const m2 = numberOrDefault(deck.skillMember2, 100);
    const m3 = numberOrDefault(deck.skillMember3, 100);
    const m4 = numberOrDefault(deck.skillMember4, 100);
    const m5 = numberOrDefault(deck.skillMember5, 100);
    const autoInternal = Math.floor((leader + (m2 + m3 + m4 + m5) * 0.2) / 10) * 10;

    return {
      power: (deck.totalPower !== undefined && deck.totalPower !== null && deck.totalPower !== '') ? String(deck.totalPower / 10000) : '29.3231',
      effi: (deck.eventBonus !== undefined && deck.eventBonus !== null && deck.eventBonus !== '') ? String(deck.eventBonus) : '250',
      internal: String(autoInternal)
    };
  };

  const defaultsA = getDeckDefaults(
    isComparisonMode ? surveyData.unifiedDecks?.deck1 : surveyData.autoDeck
  );

  const defaultsB = getDeckDefaults(surveyData.unifiedDecks?.deck2);

  return (
    <div>
      <div id="power-tab-content">
        {(!hideInputs || isComparisonMode) && (
          <InputTableWrapper alignLeft={isComparisonMode}>
            <InputRow
              label={t('power.total_power')}
              value={power}
              onChange={e => {
                const val = parseFloat(e.target.value);
                const newVal = val > 55 ? '55' : e.target.value;
                setPower(newVal);
                // Sync to unifiedDecks.deck1 if in hideInputs mode
                if (hideInputs) {
                  setSurveyData(prev => ({
                    ...prev,
                    unifiedDecks: {
                      ...prev.unifiedDecks,
                      deck1: {
                        ...prev.unifiedDecks?.deck1,
                        totalPower: e.target.value === '' ? null : parseFloat(newVal) * 10000
                      }
                    }
                  }));
                }
              }}
              suffix={t('power.suffix_man')}
              placeholder="29.3"
              max="55"
              comparisonMode={isComparisonMode}
              valueB={powerB}
              onChangeB={e => {
                const val = parseFloat(e.target.value);
                const newVal = val > 55 ? '55' : e.target.value;
                setPowerB(newVal);
                // Sync to unifiedDecks.deck2 if in hideInputs mode
                if (hideInputs) {
                  setSurveyData(prev => ({
                    ...prev,
                    unifiedDecks: {
                      ...prev.unifiedDecks,
                      deck2: {
                        ...prev.unifiedDecks?.deck2,
                        totalPower: e.target.value === '' ? null : parseFloat(newVal) * 10000
                      }
                    }
                  }));
                }
              }}
              suffixB={t('power.suffix_man')}
              placeholderB="29.3"
              showLabels={false}
              tabIndexA={1}
              tabIndexB={4}
            />
            <InputRow
              label={t('power.multiplier')}
              value={effi}
              onChange={e => {
                setEffi(e.target.value);
                // Sync to unifiedDecks.deck1 if in hideInputs mode
                if (hideInputs) {
                  setSurveyData(prev => ({
                    ...prev,
                    unifiedDecks: {
                      ...prev.unifiedDecks,
                      deck1: {
                        ...prev.unifiedDecks?.deck1,
                        eventBonus: e.target.value === '' ? null : Number(e.target.value)
                      }
                    }
                  }));
                }
              }}
              suffix="%"
              placeholder={defaultsA.effi}
              max="1000"
              comparisonMode={isComparisonMode}
              valueB={effiB}
              onChangeB={e => {
                setEffiB(e.target.value);
                // Sync to unifiedDecks.deck2 if in hideInputs mode
                if (hideInputs) {
                  setSurveyData(prev => ({
                    ...prev,
                    unifiedDecks: {
                      ...prev.unifiedDecks,
                      deck2: {
                        ...prev.unifiedDecks?.deck2,
                        eventBonus: e.target.value === '' ? null : Number(e.target.value)
                      }
                    }
                  }));
                }
              }}
              suffixB="%"
              placeholderB={defaultsB.effi}
              showLabels={false}
              tabIndexA={2}
              tabIndexB={5}
            />
            {/* Show calculated internal value for each deck in VS mode - ABOVE input */}
            {!isDetailedInput && isComparisonMode && hideInputs && (
              <tr>
                <td></td>
                <td className="pb-1">
                  <div className="flex justify-center gap-4">
                    <div className="text-center">
                      <span className="text-xs text-gray-500">{tx('내 실효치:')} </span>
                      <span className="text-xs text-blue-600 font-bold">
                        {Math.floor((() => {
                          const deck = surveyData.unifiedDecks?.deck1 || {};
                          const leader = numberOrDefault(deck.skillLeader, 120);
                          const m2 = numberOrDefault(deck.skillMember2, 100);
                          const m3 = numberOrDefault(deck.skillMember3, 100);
                          const m4 = numberOrDefault(deck.skillMember4, 100);
                          const m5 = numberOrDefault(deck.skillMember5, 100);
                          return leader + (m2 + m3 + m4 + m5) * 0.2;
                        })())}%
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-xs text-gray-500">{tx('내 실효치:')} </span>
                      <span className="text-xs text-red-600 font-bold">
                        {Math.floor((() => {
                          const deck = surveyData.unifiedDecks?.deck2 || {};
                          const leader = numberOrDefault(deck.skillLeader, 120);
                          const m2 = numberOrDefault(deck.skillMember2, 100);
                          const m3 = numberOrDefault(deck.skillMember3, 100);
                          const m4 = numberOrDefault(deck.skillMember4, 100);
                          const m5 = numberOrDefault(deck.skillMember5, 100);
                          return leader + (m2 + m3 + m4 + m5) * 0.2;
                        })())}%
                      </span>
                    </div>
                  </div>
                </td>
              </tr>
            )}
            {!isDetailedInput && (
              <InputRow
                label={
                  <div className="flex items-center justify-end gap-1 relative">
                    <span>{t('power.internal_value')}</span>
                    {!isComparisonMode && (
                      <>
                        <button
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowCalculator(!showCalculator); }}
                          className="w-4 h-4 rounded-full bg-gray-200 text-gray-600 text-[10px] flex items-center justify-center hover:bg-gray-300 transition-colors"
                        >
                          i
                        </button>
                        {showCalculator && (
                          <InternalValueCalculator
                            t={t}
                            onClose={() => setShowCalculator(false)}
                            onApply={handleCalculatorApply}
                            isComparisonMode={isComparisonMode}
                            autoDeck={surveyData.autoDeck}
                            onUpdateAutoDeck={(key, value) => {
                              setSurveyData(prev => ({
                                ...prev,
                                autoDeck: {
                                  ...prev.autoDeck,
                                  [key]: value
                                }
                              }));
                            }}
                          />
                        )}
                      </>
                    )}
                  </div>
                }
                value={internalValue}
                onChange={e => {
                  const val = Math.min(288, parseInt(e.target.value) || 0);
                  const newVal = val > 0 ? val.toString() : e.target.value;
                  setInternalValue(newVal);
                  // Sync to surveyData.internalValue
                  if (hideInputs) {
                    setSurveyData(prev => {
                      const update = { ...prev };

                      if (isComparisonMode) {
                        // VS Mode: Update Deck 1 specifically
                        update.unifiedDecks = {
                          ...prev.unifiedDecks,
                          deck1: {
                            ...prev.unifiedDecks?.deck1,
                            internalValue: newVal,
                            isManualInternalEdit: true
                          }
                        };
                      } else {
                        // Normal Mode: Update top-level internalValue (which syncs to Active Deck)
                        update.internalValue = newVal;
                        update.isManualInternalEdit = true;
                      }

                      return update;
                    });
                  }
                }}
                suffix="%"
                placeholder={defaultsA.internal}
                max="288"
                comparisonMode={isComparisonMode}
                valueB={internalValueB}
                onChangeB={e => {
                  const val = Math.min(288, parseInt(e.target.value) || 0);
                  const newVal = val > 0 ? val.toString() : e.target.value;
                  setInternalValueB(newVal);
                  // Sync to surveyData.internalValueB (Deck 2)
                  if (hideInputs) {
                    setSurveyData(prev => ({
                      ...prev,
                      unifiedDecks: {
                        ...prev.unifiedDecks,
                        deck2: {
                          ...prev.unifiedDecks?.deck2,
                          internalValue: newVal,
                          isManualInternalEdit: true
                        }
                      },
                      // We also sync internalValueB for the PowerTab view itself,
                      // though usually it reads from decks.
                      // Let's keep it clean.
                      // Note: DeckTab's unifiedDecks logic handles syncing back to top level keys if needed,
                      // but 'internalValueB' is not a top level usage for DeckTab usually (only 'internalValue').
                    }));
                  }
                }}
                suffixB="%"
                placeholderB={defaultsB.internal}
                showLabels={true}
                tabIndexA={3}
                tabIndexB={6}
              />
            )}
            {!isDetailedInput && [internalValue, isComparisonMode ? internalValueB : null].some(val => {
              const num = parseFloat(val);
              return num >= 100 && num <= 140;
            }) && (
                <tr>
                  <td colSpan="2" className="text-center text-red-600 text-xs font-bold whitespace-pre-line pb-2">
                    {t('power.internal_value_warning')}
                  </td>
                </tr>
              )}
          </InputTableWrapper>
        )}
        {isDetailedInput ? (
          <>
            {checkboxElement}
            {detailedGridElement}
            {descriptionElement}
          </>
        ) : (
          <>
            {checkboxElement}
            {descriptionElement}
          </>
        )}



        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 w-full mb-3">
          <SkillPushControl checked={firstPick}
            onChange={value => setSurveyData(prev => ({ ...prev, eventFirstPick: value }))}
            label={t('power.first_pick')} helpLabel={t('power.first_pick_help_label')} guideMultiFirst />
          <label className="event-skill-delay">
            <span>{t('power.skill_fever_delay')}</span>
            <input type="number" min="0" max="30000" step="1" inputMode="numeric"
              className="rounded border border-gray-300 bg-transparent text-right"
              disabled={firstPick} value={storedDelayMs} placeholder="200"
              onChange={event => {
                const value = event.target.value;
                setSurveyData(prev => ({ ...prev, eventSkillFeverDelayMs: value === '' ? '' : Math.max(0, Math.min(30000, Number(value) || 0)) }));
              }} />
            <span>ms</span>
          </label>
        </div>
        <div className="flex justify-center w-full mb-4 gap-2">
          {/* Search Toggle Button */}
          <button
            className={`calc-power-search-toggle px-3 py-1.5 text-sm font-bold rounded-lg shadow-md transition-all duration-200 border border-gray-200 flex items-center gap-1 ${isSearchOpen ? 'is-active bg-indigo-500 text-white border-indigo-600' : 'bg-white text-gray-500 hover:bg-gray-50'}`}
            onClick={() => setIsSearchOpen(!isSearchOpen)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            {t('power.search')}
          </button>

          {/* Comparison Mode Toggle */}
          <button
            className={`px-3 py-1.5 text-sm font-bold rounded-lg shadow-md transition-all duration-200 border border-gray-200 ${isComparisonMode ? 'bg-purple-500 text-white border-purple-600' : 'bg-white text-gray-500 hover:bg-gray-50'}`}
            onClick={() => setIsComparisonMode(!isComparisonMode)}
          >
            {t('power.vs_mode')}
          </button>

          <button
            className="calc-score-table-button calc-score-table-button-blue px-3 py-1.5 text-sm bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-lg shadow-md transition-all duration-200"
            onClick={() => setShowMySekaiTable(!showMySekaiTable)}
          >
            {language === 'ko' ? '마이세카이 점수표' : t('power.mysekai_table')}
          </button>
        </div>
        {/* Search Bar */}
        <div className={`transition-all duration-300 ${isSearchOpen ? 'max-h-40 opacity-100 mb-4 overflow-visible' : 'max-h-0 opacity-0 overflow-hidden'}`}>
          <div ref={searchContainerRef} className="calc-power-search-panel bg-white rounded-xl shadow-sm border border-indigo-100 p-4 mx-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value) setSelectedSong(null);
                  }}
                  onFocus={() => setIsDropdownVisible(true)}
                  placeholder={t('challenge_score.song_name') || "곡 제목"}
                  className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all"
                />
                {/* Autocomplete Dropdown */}
                {searchResults.length > 0 && isDropdownVisible && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 z-[100] max-h-60 overflow-y-auto">
                    {searchResults.map((song) => (
                      <div
                        key={song.id}
                        onClick={() => handleSelectSong(song)}
                        className={`px-4 hover:bg-indigo-50 cursor-pointer transition-colors border-b border-gray-50 last:border-none ${language === 'ko'
                          ? 'py-1.5 flex flex-col justify-center items-start' // Korean: Compact vertical stack
                          : 'py-3 flex justify-between items-center'          // Others: Standard horizontal split
                          }`}
                      >
                        <span className="font-medium text-gray-700 truncate w-full">
                          {language === 'ko' ? song.name : song.title_jp}
                        </span>
                        {language === 'ko' && (
                          <span className="text-[10px] text-gray-400 truncate w-full -mt-0.5">
                            {song.title_jp}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <CustomSelectDropdown
                value={searchDifficulty}
                onChange={setSearchDifficulty}
                ariaLabel={t('challenge_score.difficulty') || 'Difficulty'}
                buttonClassName="!h-10 !rounded-lg !border-gray-200 !px-7 !text-sm !font-medium !text-gray-700"
                options={[
                  { value: 'easy', label: 'EASY' },
                  { value: 'normal', label: 'NORMAL' },
                  { value: 'hard', label: 'HARD' },
                  { value: 'expert', label: 'EXPERT' },
                  { value: 'master', label: 'MASTER' },
                  { value: 'append', label: 'APPEND' },
                ]}
              />
            </div>
          </div>
        </div>
        <div className={`overflow-hidden transition-all duration-200 ease-in-out ${showMySekaiTable ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <MySekaiTable />
        </div>

        <div className="w-full mt-4 mb-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white text-gray-600 text-[10px] md:text-xs uppercase tracking-wider border-b border-gray-200">
                  <th className="px-1 py-1 md:px-4 md:py-2 font-bold text-center select-none" style={{ width: '27%' }}>{t('power.song')}</th>
                  <th className="px-1 py-1 md:px-4 md:py-2 font-bold text-center select-none">{t('power.fire')}</th>
                  {/* Result Header A */}
                  <th className={`px-1 py-1 md:px-4 md:py-2 font-extrabold text-center select-none text-xs md:text-base ${isComparisonMode ? 'text-blue-600' : ''}`}>
                    <div className="flex flex-col leading-tight">
                      <span>{parseFloat(power || '29.3231').toFixed(1)}{t('power.suffix_man')}/{effi || '250'}%</span>
                      <span className={`text-[10px] md:text-xs font-normal ${isComparisonMode ? 'text-blue-500' : 'text-gray-500'}`}>
                        {t('power.internal_value')}:{isDetailedInput ? calculateAverage(detailedSkills) : (internalValue || '200')}%
                        {isDetailedInput && `(${t('power.average')})`}
                      </span>
                    </div>
                  </th>
                  {isComparisonMode && (
                    <th className="px-1 py-1 md:px-4 md:py-2 font-extrabold text-center select-none text-red-500 text-xs md:text-base">
                      <div className="flex flex-col leading-tight">
                        <span>{parseFloat(powerB || '29.3231').toFixed(1)}{t('power.suffix_man')}/{effiB || '250'}%</span>
                        <span className="text-[10px] md:text-xs text-red-500 font-normal">
                          {t('power.internal_value')}:{isDetailedInput ? calculateAverage(detailedSkillsB) : (internalValueB || '200')}%
                          {isDetailedInput && `(${t('power.average')})`}
                        </span>
                      </div>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {/* Custom Result Row */}
                {selectedSong && (
                  <tr className="calc-power-search-result-row hover:bg-indigo-50 transition-colors duration-200 group/row bg-indigo-50/30">
                    <td className="px-2 py-2 md:px-4 font-bold text-gray-800 text-[15px] md:text-base text-center align-middle relative">
                      <div className="flex flex-wrap items-center justify-center min-h-[40px] gap-1">
                        <span>{language === 'ko' ? selectedSong.name : selectedSong.title_jp}</span>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide ${searchDifficulty === 'master' || searchDifficulty === 'append' || searchDifficulty === 'expert' ? '' : 'bg-gray-100 text-gray-600 border border-gray-200 shadow-sm'} leading-tight`}
                          style={
                            searchDifficulty === 'master' ? { backgroundColor: '#cc33ff', color: '#FFFFFF' } :
                              searchDifficulty === 'append' ? { background: 'linear-gradient(to bottom right, #ad92fd, #fe7bde)', color: '#FFFFFF' } :
                                searchDifficulty === 'expert' ? { backgroundColor: '#ff4477', color: '#FFFFFF' } :
                                  searchDifficulty === 'hard' ? { border: '1px solid #ffcc00', backgroundColor: '#ffcc00', color: '#FFFFFF' } :
                                    searchDifficulty === 'normal' ? { border: '1px solid #33ccff', backgroundColor: '#33ccff', color: '#FFFFFF' } :
                                      searchDifficulty === 'easy' ? { border: '1px solid #13d675', backgroundColor: '#13d675', color: '#FFFFFF' } : {}
                          }
                        >
                          {searchDifficulty === 'master' ? 'MAS' :
                            searchDifficulty === 'append' ? 'APD' :
                              searchDifficulty === 'expert' ? 'EX' :
                                searchDifficulty.toUpperCase()}
                        </span>
                      </div>
                      <button
                        onClick={() => { setSelectedSong(null); setSearchQuery(''); }}
                        className="absolute left-1 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-red-500 transition-colors p-1"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </td>
                    <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle">
                      {renderFireSelect('custom')}
                    </td>
                    <td className={`px-1 py-1 md:px-4 md:py-2 text-center align-middle whitespace-nowrap min-w-[80px] md:min-w-[100px] ${isComparisonMode ? 'bg-blue-50/30' : ''}`}>
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-blue-600 font-bold tracking-tight text-base md:text-lg">
                          {renderScore(customScore)}
                        </span>
                        {renderDiff(customScore, customScoreB)}
                      </div>
                    </td>
                    {isComparisonMode && (
                      <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle bg-red-50/30 whitespace-nowrap min-w-[80px] md:min-w-[100px]">
                        <div className="flex flex-col items-center justify-center">
                          <span className="text-red-600 text-base md:text-lg font-bold tracking-tight">
                            {renderScore(customScoreB, true)}
                          </span>
                          {renderDiff(customScoreB, customScore)}
                        </div>
                      </td>
                    )}
                  </tr>
                )}
                <tr className="hover:bg-gray-50 transition-colors duration-200 group/row">
                  <td className="px-1 py-1 md:px-4 md:py-2 font-bold text-gray-800 text-base md:text-base text-center align-middle">
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      <span>{t('power.songs.lost_and_found')}</span>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide bg-[#ffcc00] text-white border border-[#ffcc00] leading-tight">
                        HARD
                      </span>
                    </div>
                  </td>
                  <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle">
                    {renderFireSelect('loAndFound')}
                  </td>
                  <td className={`px-1 py-1 md:px-4 md:py-2 text-center align-middle whitespace-nowrap min-w-[80px] md:min-w-[100px] ${isComparisonMode ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex flex-col items-center justify-center">
                      <span className="text-blue-600 font-bold tracking-tight text-base md:text-lg">
                        {renderScore(loAndFoundScore)}
                      </span>
                      {renderDiff(loAndFoundScore, loAndFoundScoreB)}
                    </div>
                  </td>
                  {isComparisonMode && (
                    <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle bg-red-50/30 whitespace-nowrap min-w-[80px] md:min-w-[100px]">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-red-600 text-base md:text-lg font-bold tracking-tight">
                          {renderScore(loAndFoundScoreB, true)}
                        </span>
                        {renderDiff(loAndFoundScoreB, loAndFoundScore)}
                      </div>
                    </td>
                  )}
                </tr>
                <tr className="hover:bg-gray-50 transition-colors duration-200 group/row">
                  <td className="px-1 py-1 md:px-4 md:py-2 font-bold text-gray-800 text-base md:text-base text-center align-middle">
                    {t('power.songs.omakase')}
                  </td>
                  <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle">
                    {renderFireSelect('omakase')}
                  </td>
                  <td className={`px-1 py-1 md:px-4 md:py-2 text-center align-middle whitespace-nowrap min-w-[80px] md:min-w-[100px] ${isComparisonMode ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex flex-col items-center justify-center">
                      <span className="text-blue-600 font-bold tracking-tight text-base md:text-lg">
                        {renderScore(omakaseScore)}
                      </span>
                      {renderDiff(omakaseScore, omakaseScoreB)}
                    </div>
                  </td>
                  {isComparisonMode && (
                    <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle bg-red-50/30 whitespace-nowrap min-w-[80px] md:min-w-[100px]">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-red-600 text-base md:text-lg font-bold tracking-tight">
                          {renderScore(omakaseScoreB, true)}
                        </span>
                        {renderDiff(omakaseScoreB, omakaseScore)}
                      </div>
                    </td>
                  )}
                </tr>
                <tr className="hover:bg-gray-50 transition-colors duration-200 group/row">
                  <td className="px-1 py-1 md:px-4 md:py-2 font-bold text-gray-800 text-base md:text-base text-center align-middle">
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      <span>{t('power.songs.envy')}</span>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide bg-[#ff4477] text-white leading-tight">
                        EX
                      </span>
                    </div>
                  </td>
                  <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle">
                    {renderFireSelect('envy')}
                  </td>
                  <td className={`px-1 py-1 md:px-4 md:py-2 text-center align-middle whitespace-nowrap min-w-[80px] md:min-w-[100px] ${isComparisonMode ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex flex-col items-center justify-center">
                      <span className="text-blue-600 font-bold tracking-tight text-base md:text-lg">
                        {renderScore(envyScore)}
                      </span>
                      {renderDiff(envyScore, envyScoreB)}
                    </div>
                  </td>
                  {isComparisonMode && (
                    <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle bg-red-50/30 whitespace-nowrap min-w-[80px] md:min-w-[100px]">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-red-600 text-base md:text-lg font-bold tracking-tight">
                          {renderScore(envyScoreB, true)}
                        </span>
                        {renderDiff(envyScoreB, envyScore)}
                      </div>
                    </td>
                  )}
                </tr>
                <tr className="hover:bg-gray-50 transition-colors duration-200 group/row">
                  <td className="px-1 py-1 font-bold text-gray-800 text-base md:px-2 md:py-2 md:text-base text-center align-middle">
                    <div className="flex items-center justify-center gap-1">
                      <CustomSelectDropdown
                        ariaLabel={t('power.auto_song_select')}
                        value={selectedPowerAutoSong.key}
                        options={POWER_AUTO_SONG_OPTIONS.map(option => ({
                          value: option.key,
                          label: t(option.translationKey),
                        }))}
                        onChange={setSelectedPowerAutoSong}
                        className="shrink-0"
                        buttonClassName="h-7 rounded-md px-2 text-sm md:text-base"
                        showChevron={false}
                      />
                      <span className="inline-flex items-center rounded bg-pink-100 px-1 py-0.5 text-[9px] font-extrabold leading-tight text-pink-600">
                        AUTO
                      </span>
                    </div>
                  </td>
                  <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle">
                    {renderFireSelect('creationMyth', 1, t('power.auto_energy'))}
                  </td>
                  <td className={`px-1 py-1 md:px-4 md:py-2 text-center align-middle whitespace-nowrap min-w-[80px] md:min-w-[100px] ${isComparisonMode ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex flex-col items-center justify-center">
                      <span className="text-blue-600 text-base md:text-lg font-bold tracking-tight">
                        {creationMythScore.min.toLocaleString()}
                      </span>
                      {renderDiff(creationMythScore, creationMythScoreB, 'min')}
                    </div>
                  </td>
                  {isComparisonMode && (
                    <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle bg-red-50/30 whitespace-nowrap min-w-[80px] md:min-w-[100px]">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-red-600 text-base md:text-lg font-bold tracking-tight">
                          {creationMythScoreB.min.toLocaleString()}
                        </span>
                        {renderDiff(creationMythScoreB, creationMythScore, 'min')}
                      </div>
                    </td>
                  )}
                </tr>
                <tr className="hover:bg-gray-50 transition-colors duration-200 group/row">
                  <td className="px-1 py-1 md:px-4 md:py-2 font-bold text-gray-800 text-base md:text-base text-center align-middle">
                    {t('power.songs.mysekai')}
                  </td>
                  <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle">
                    {renderFireSelect('mySekai', 1, t('power.mysekai_energy'))}
                  </td>
                  <td className={`px-1 py-1 md:px-4 md:py-2 text-center align-middle whitespace-nowrap min-w-[80px] md:min-w-[100px] ${isComparisonMode ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex flex-col items-center">
                      {nextMySekaiOptions && (
                        <div className={`${isComparisonMode ? 'text-[9px] md:text-[10px] leading-tight' : 'text-xs md:text-sm'} text-gray-500 mb-0.5`}>
                          <span className="font-medium">{calculateMySekaiEnergyScore(nextMySekaiOptions.nextScore, mySekaiEnergy).toLocaleString()}EP :</span>
                          {isComparisonMode ? <br /> : ' '}
                          {nextMySekaiOptions.option1 && (
                            <span className="text-blue-600 font-bold">
                              {nextMySekaiOptions.option1.power}/{nextMySekaiOptions.option1.effi}
                            </span>
                          )}
                          {nextMySekaiOptions.option1 && nextMySekaiOptions.option2 && ' or '}
                          {nextMySekaiOptions.option2 && (
                            <span className="text-pink-600 font-bold">
                              {nextMySekaiOptions.option2.power}/{nextMySekaiOptions.option2.effi}
                            </span>
                          )}
                        </div>
                      )}
                      <span className="text-green-600 text-base md:text-lg font-bold tracking-tight">
                        {mySekaiScore > 0 ? calculateMySekaiEnergyScore(mySekaiScore, mySekaiEnergy).toLocaleString() : 'N/A'}
                      </span>
                    </div>
                  </td>
                  {isComparisonMode && (
                    <td className="px-1 py-1 md:px-4 md:py-2 text-center align-middle bg-red-50/30 whitespace-nowrap min-w-[80px] md:min-w-[100px]">
                      <div className="flex flex-col items-center">
                        {nextMySekaiOptionsB && (
                          <div className="text-[9px] md:text-[10px] leading-tight text-gray-500 mb-0.5">
                            <span className="font-medium">{calculateMySekaiEnergyScore(nextMySekaiOptionsB.nextScore, mySekaiEnergy).toLocaleString()}EP :</span>
                            <br />
                            {nextMySekaiOptionsB.option1 && (
                              <span className="text-blue-600 font-bold">
                                {nextMySekaiOptionsB.option1.power}/{nextMySekaiOptionsB.option1.effi}
                              </span>
                            )}
                            {nextMySekaiOptionsB.option1 && nextMySekaiOptionsB.option2 && ' or '}
                            {nextMySekaiOptionsB.option2 && (
                              <span className="text-pink-600 font-bold">
                                {nextMySekaiOptionsB.option2.power}/{nextMySekaiOptionsB.option2.effi}
                              </span>
                            )}
                          </div>
                        )}
                        <span className="text-green-600 text-base md:text-lg font-bold tracking-tight">
                          {mySekaiScoreB > 0 ? calculateMySekaiEnergyScore(mySekaiScoreB, mySekaiEnergy).toLocaleString() : 'N/A'}
                        </span>
                      </div>
                    </td>
                  )}
                </tr>
                <tr className="hover:bg-gray-50 transition-colors duration-200 group/row border-t border-gray-200">
                  <td className="px-1 py-1 md:px-4 md:py-2 font-bold text-gray-800 text-sm md:text-base text-center align-middle bg-white">
                    {t('power.refresh_1percent_score')}
                  </td>
                  <td colSpan={isComparisonMode ? 3 : 2} className="px-1 py-1 md:px-4 md:py-2 align-middle bg-white">
                    <div className="flex flex-row w-full h-full">
                      <div className="flex-1 flex flex-col items-center justify-center px-1 md:px-2 py-2">
                        <span className="text-[10px] md:text-xs text-gray-500 font-bold mb-1">{t('power.envy_10_fire_basis')}</span>
                        <div className="flex items-baseline gap-1">
                          <span className="text-indigo-600 font-extrabold text-sm md:text-lg tabular-nums">
                            {envy10FireScore?.max > 0 ? Math.floor(envy10FireScore.max * (1 / ENVY_REFRESH_GAUGE)).toLocaleString() : 'N/A'}
                          </span>
                          {isComparisonMode && envy10FireScoreB?.max > 0 && envy10FireScore?.max > 0 && (
                            <span className="text-[10px] md:text-xs text-red-500 font-bold ml-1">
                              ({Math.floor(envy10FireScoreB.max * (1 / ENVY_REFRESH_GAUGE)).toLocaleString()})
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex-1 flex flex-col items-center justify-center px-1 md:px-2 py-2">
                        <span className="text-[10px] md:text-xs text-gray-500 font-bold mb-1">{t('power.mysekai_booster_basis')}</span>
                        <div className="flex items-baseline gap-1">
                          <span className="text-teal-600 font-extrabold text-sm md:text-lg tabular-nums">
                            {mySekaiScore > 0 ? Math.floor(Number(mySekaiScore) * MY_SEKAI_1PERCENT_STAMINA).toLocaleString() : 'N/A'}
                          </span>
                          {isComparisonMode && mySekaiScoreB > 0 && mySekaiScore > 0 && (
                            <span className="text-[10px] md:text-xs text-red-500 font-bold ml-1">
                              ({Math.floor(Number(mySekaiScoreB) * MY_SEKAI_1PERCENT_STAMINA).toLocaleString()})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>


          </div>
        </div>

        {/* View All Songs Button - Relocated */}
        <div className="flex flex-col mb-4">
          <div className="flex justify-end gap-2 mb-2">
            <button
              type="button"
              onClick={() => toggleAllSongsTable('solo')}
              aria-pressed={allSongsTableMode === 'solo'}
              className={`calc-score-table-button calc-score-table-button-blue px-4 py-2 text-white text-xs font-bold rounded-lg shadow-sm transition-colors flex items-center gap-1 ${allSongsTableMode === 'solo' ? 'bg-sky-600 hover:bg-sky-700' : 'bg-sky-500 hover:bg-sky-600'}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              {t('power.view_solo_scores')}
            </button>
            <button
              type="button"
              onClick={() => toggleAllSongsTable('multi')}
              aria-pressed={allSongsTableMode === 'multi'}
              className="calc-score-table-button calc-score-table-button-purple px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-sm transition-colors flex items-center gap-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
              {t('power.view_all_scores')}
            </button>
          </div>

          <AllSongsTable
            isActive={isActive}
            isVisible={allSongsTableMode !== null}
            isSoloMode={isSoloTable}
            skillPush={skillPush}
            language={language}
            power={isSoloTable ? soloPower : power}
            effi={isSoloTable ? soloEffi : effi}
            skills={isSoloTable ? soloSkills.min : getSkillsArray(isDetailedInput, detailedSkills, internalValue)}
            maxSkills={isSoloTable ? soloSkills.max : undefined}
          />
        </div>

        <div className="w-[85%] max-w-[240px] mx-auto space-y-4 mb-4 -mt-3">
          <div className="bg-white rounded-lg p-3">
            <h4 className="text-center font-bold text-gray-700 mb-3 text-sm">{t('power.efficiency.title')}</h4>
            {/* Multi */}
            <div className="grid grid-cols-2 items-center text-center">
              <span className="text-gray-600 text-sm font-bold">{t('power.efficiency.multi_short')}</span>
              <span className="font-bold text-blue-600 text-lg">
                {typeof multiEff === 'number' ? multiEff.toFixed(2) + '%' : multiEff}
              </span>
            </div>

            <div className="my-2"></div>

            {/* Solo */}
            <div className="grid grid-cols-2 items-center text-center">
              <span className="text-gray-600 text-sm font-bold">{t('power.efficiency.solo_short')}</span>
              <span className="font-bold text-blue-600 text-lg">
                {typeof soloEff === 'number' ? soloEff.toFixed(2) + '%' : soloEff}
              </span>
            </div>

            <div className="my-2"></div>

            {/* Auto */}
            <div className="grid grid-cols-2 items-center text-center">
              <span className="text-gray-600 text-sm font-bold">{t('power.efficiency.auto_short')}</span>
              <span className="font-bold text-blue-600 text-lg">
                {typeof autoEff === 'number' ? autoEff.toFixed(2) + '%' : autoEff}
              </span>
            </div>
          </div>
        </div>


        <p style={{ fontSize: '12px', color: '#666', marginTop: '-20px', marginBottom: '-20px', whiteSpace: 'pre-line' }}>{t('power.desc_bottom')}</p>
      </div>
    </div >
  );
};

export default React.memo(PowerTab, (previous, next) => previous.isActive === false && next.isActive === false);
