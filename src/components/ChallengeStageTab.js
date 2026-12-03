import React from 'react';
import { challengePoints } from '../utils/progression';
import { InputTableWrapper, InputRow, SelectRow } from './common/InputComponents';
import { challData, CHALL_MAX_STAGE, CHALL_EX_STAGE } from '../data/challData';
import { useTranslation } from '../contexts/LanguageContext';

function parseStage(value, allowExAlias = false) {
    const text = String(value).trim();
    if (text.toUpperCase() === 'EX') return CHALL_EX_STAGE;
    if (!/^\d+$/.test(text)) return null;
    const stage = Number(text);
    if (!Number.isSafeInteger(stage)) return null;
    if (allowExAlias && stage > CHALL_MAX_STAGE) return CHALL_EX_STAGE;
    return stage >= 1 && stage <= CHALL_MAX_STAGE ? stage : null;
}

const ChallengeStageTab = ({ surveyData, setSurveyData }) => {
    const { t } = useTranslation();
    const currentStage = surveyData.currentStage ?? '';
    const setCurrentStage = (val) => setSurveyData(prev => ({ ...prev, currentStage: typeof val === 'function' ? val(prev.currentStage || '') : val }));
    const remainingScore = surveyData.remainingScore ?? '';
    const setRemainingScore = (val) => setSurveyData(prev => ({ ...prev, remainingScore: typeof val === 'function' ? val(prev.remainingScore || '') : val }));
    const targetStage = surveyData.targetStage ?? '';
    const setTargetStage = (val) => setSurveyData(prev => ({ ...prev, targetStage: typeof val === 'function' ? val(prev.targetStage || '') : val }));
    const challengeScore = surveyData.challengeScore ?? '';
    const setChallengeScore = (val) => setSurveyData(prev => ({ ...prev, challengeScore: typeof val === 'function' ? val(prev.challengeScore || '') : val }));
    const pass = surveyData.pass || '1';
    const setPass = (val) => setSurveyData(prev => ({ ...prev, pass: typeof val === 'function' ? val(prev.pass || '1') : val }));

    const current = parseStage(currentStage === '' ? 120 : currentStage);
    const target = parseStage(targetStage === '' ? 'EX' : targetStage, true);
    const validStages = current !== null && target !== null && current < target;
    const neededScore = validStages
        ? challData[target - 1].cumulative - challData[current].cumulative + Number(remainingScore === '' ? 4518 : remainingScore)
        : 0;
    const scorePerPlay = challengePoints(Number(challengeScore === '' ? 260 : challengeScore) * 10000, Number(pass) === 1);
    const neededPlays = Math.ceil(neededScore / scorePerPlay);

    return (
        <div id="challenge-stage-tab-content" className="p-4 space-y-4">
            {/* Input Section */}
            <InputTableWrapper>
                <InputRow
                    label={t('challenge_stage.current_stage')}
                    value={currentStage}
                    onChange={e => setCurrentStage(e.target.value)}
                    placeholder="120"
                    min="1"
                />
                <InputRow
                    label={t('challenge_stage.remaining_score')}
                    value={remainingScore}
                    onChange={e => setRemainingScore(e.target.value)}
                    placeholder="4518"
                    min="0"
                />
                <InputRow
                    label={t('challenge_stage.target_stage')}
                    value={targetStage !== '' && target === CHALL_EX_STAGE ? 'EX' : targetStage}
                    onChange={e => setTargetStage(e.target.value)}
                    type="text"
                    placeholder="EX"
                    min="1"
                />
                <InputRow
                    label={t('challenge_stage.challenge_score')}
                    value={challengeScore}
                    onChange={e => setChallengeScore(e.target.value)}
                    suffix={t('challenge_stage.suffix_man')}
                    placeholder="260"
                    min="0"
                    max="300"
                />
                <SelectRow
                    label={t('challenge_stage.pass_status')}
                    value={pass}
                    onChange={e => setPass(e.target.value)}
                    options={[
                        { value: "1", label: "Y" },
                        { value: "2", label: "N" },
                    ]}
                />
            </InputTableWrapper>

            {/* Result Section - Amatsuyu Style */}
            <div className="w-[85%] max-w-[280px] mx-auto space-y-4">
                {!validStages ? (
                    <div className="text-red-500 font-bold text-center text-sm">
                        {t('challenge_stage.error_stage')}<br />
                        <span className="text-gray-500 font-normal text-xs">{t('challenge_stage.ex_stage_desc')}</span>
                    </div>
                ) : (
                    <>
                        <div className="bg-white rounded-lg  p-3">
                            <div className="grid grid-cols-2 items-center mb-1 text-center">
                                <span className="text-gray-600">{t('challenge_stage.needed_score')}</span>
                                <span className="font-bold text-blue-600">{neededScore.toLocaleString()}</span>
                            </div>
                            <div className="grid grid-cols-2 items-center mb-1 text-center">
                                <span className="text-gray-600">{t('challenge_stage.score_per_round')}</span>
                                <span className="font-bold text-blue-600">{scorePerPlay.toLocaleString()}</span>
                            </div>
                            <div className="grid grid-cols-2 items-center pt-1 border-t mt-1 text-center">
                                <span className="text-gray-600">{t('challenge_stage.remaining_days')}</span>
                                <span className="font-bold text-blue-600">{neededPlays.toLocaleString()}{t('challenge_stage.suffix_day')}</span>
                            </div>
                        </div>

                        <div className="text-sm text-gray-600 text-center space-y-2">
                            <div className="flex flex-col space-y-1">
                            </div>
                            <div className="text-xs text-gray-400 mt-2">
                                {t('challenge_stage.ex_stage_desc')}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default ChallengeStageTab;
