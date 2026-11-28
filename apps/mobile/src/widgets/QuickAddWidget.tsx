import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetDraftState } from './widgetStorage';

interface QuickAddWidgetProps {
  state: WidgetDraftState;
}

const KEYPAD_ROW_1 = ['1', '2', '3', '4', '5'];
const KEYPAD_ROW_2 = ['6', '7', '8', '9', '0'];
const PRESETS = [50, 100, 500];

export function QuickAddWidget({ state }: QuickAddWidgetProps) {
  const isExpense = state.mode === 'expense';
  const accentColor = isExpense ? '#B8332A' : '#1E6F50';
  const activeCat =
    state.categories.length > 0
      ? state.categories[state.categoryIndex % state.categories.length]
      : null;
  const categoryLabel = activeCat ? activeCat.name : 'Category';

  const formattedAmount = state.amountStr
    ? Number(state.amountStr).toLocaleString('en-IN')
    : '0';

  const statusColor = state.statusType === 'error' ? '#B8332A' : '#1E6F50';

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#F7F5F0',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#DED9CE',
        padding: 10,
        flexDirection: 'column',
        justifyContent: 'space-between',
        flexGap: 6,
      }}
    >
      {/* Row 1: Mode Switcher (Expense | Saved) + Category Cycle Pill */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexGap: 6,
        }}
      >
        {/* Mode Switch */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            backgroundColor: '#FFFFFF',
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#DED9CE',
            padding: 2,
            flexGap: 2,
          }}
        >
          <FlexWidget
            style={{
              backgroundColor: isExpense ? '#B8332A' : '#FFFFFF',
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
            clickAction="SET_MODE"
            clickActionData={{ mode: 'expense' }}
          >
            <TextWidget
              text="Expense"
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: isExpense ? '#FFFFFF' : '#5C6470',
              }}
            />
          </FlexWidget>

          <FlexWidget
            style={{
              backgroundColor: !isExpense ? '#1E6F50' : '#FFFFFF',
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
            clickAction="SET_MODE"
            clickActionData={{ mode: 'saved' }}
          >
            <TextWidget
              text="Saved"
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: !isExpense ? '#FFFFFF' : '#5C6470',
              }}
            />
          </FlexWidget>
        </FlexWidget>

        {/* Category Selector Pill */}
        <FlexWidget
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#DED9CE',
            paddingHorizontal: 10,
            paddingVertical: 6,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          clickAction="CYCLE_CATEGORY"
        >
          <TextWidget
            text={`${categoryLabel} ▾`}
            maxLines={1}
            truncate="END"
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: '#1A2230',
            }}
          />
        </FlexWidget>
      </FlexWidget>

      {/* Row 2: Amount Input Readout + Backspace / Clear */}
      <FlexWidget
        style={{
          width: 'match_parent',
          backgroundColor: '#FFFFFF',
          borderRadius: 12,
          borderWidth: 1,
          borderColor: accentColor,
          paddingHorizontal: 12,
          paddingVertical: 7,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexGap: 6,
        }}
      >
        <FlexWidget
          style={{
            flex: 1,
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <TextWidget
            text={`₹ ${formattedAmount}`}
            maxLines={1}
            style={{
              fontSize: 22,
              fontWeight: '800',
              color: '#1A2230',
            }}
          />
          {state.statusMessage ? (
            <TextWidget
              text={state.statusMessage}
              maxLines={1}
              truncate="END"
              style={{
                fontSize: 10,
                fontWeight: '700',
                color: statusColor,
              }}
            />
          ) : null}
        </FlexWidget>

        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 4,
          }}
        >
          <FlexWidget
            style={{
              backgroundColor: '#FAF8F5',
              borderRadius: 8,
              borderWidth: 1,
              borderColor: '#DED9CE',
              paddingHorizontal: 9,
              paddingVertical: 5,
            }}
            clickAction="BACKSPACE"
          >
            <TextWidget
              text="⌫"
              style={{ fontSize: 12, fontWeight: '700', color: '#1A2230' }}
            />
          </FlexWidget>

          <FlexWidget
            style={{
              backgroundColor: '#FAF8F5',
              borderRadius: 8,
              borderWidth: 1,
              borderColor: '#DED9CE',
              paddingHorizontal: 9,
              paddingVertical: 5,
            }}
            clickAction="CLEAR"
          >
            <TextWidget
              text="C"
              style={{ fontSize: 12, fontWeight: '700', color: '#5C6470' }}
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* Row 3: Quick Amount Presets + Open Full Form */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          flexGap: 5,
        }}
      >
        {PRESETS.map((val) => (
          <FlexWidget
            key={val}
            style={{
              flex: 1,
              backgroundColor: '#FFFFFF',
              borderRadius: 8,
              borderWidth: 1,
              borderColor: '#DED9CE',
              paddingVertical: 5,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            clickAction="ADD_PRESET"
            clickActionData={{ value: val }}
          >
            <TextWidget
              text={`+₹${val}`}
              style={{ fontSize: 11, fontWeight: '700', color: '#1A2230' }}
            />
          </FlexWidget>
        ))}

        <FlexWidget
          style={{
            backgroundColor: '#E8EFEA',
            borderRadius: 8,
            borderWidth: 1,
            borderColor: '#DED9CE',
            paddingHorizontal: 10,
            paddingVertical: 5,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'expensetracker://add' }}
        >
          <TextWidget
            text="More ↗"
            style={{ fontSize: 11, fontWeight: '700', color: '#1B4332' }}
          />
        </FlexWidget>
      </FlexWidget>

      {/* Row 4 & 5: Compact 5x2 Keypad */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'column',
          flexGap: 4,
        }}
      >
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            flexGap: 4,
          }}
        >
          {KEYPAD_ROW_1.map((digit) => (
            <FlexWidget
              key={digit}
              style={{
                flex: 1,
                backgroundColor: '#FFFFFF',
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#DED9CE',
                paddingVertical: 6,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              clickAction="KEY_DIGIT"
              clickActionData={{ digit }}
            >
              <TextWidget
                text={digit}
                style={{ fontSize: 13, fontWeight: '700', color: '#1A2230' }}
              />
            </FlexWidget>
          ))}
        </FlexWidget>

        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            flexGap: 4,
          }}
        >
          {KEYPAD_ROW_2.map((digit) => (
            <FlexWidget
              key={digit}
              style={{
                flex: 1,
                backgroundColor: '#FFFFFF',
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#DED9CE',
                paddingVertical: 6,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              clickAction="KEY_DIGIT"
              clickActionData={{ digit }}
            >
              <TextWidget
                text={digit}
                style={{ fontSize: 13, fontWeight: '700', color: '#1A2230' }}
              />
            </FlexWidget>
          ))}
        </FlexWidget>
      </FlexWidget>

      {/* Save Action Button */}
      <FlexWidget
        style={{
          width: 'match_parent',
          backgroundColor: accentColor,
          borderRadius: 10,
          paddingVertical: 8,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        clickAction="SAVE_ENTRY"
      >
        <TextWidget
          text={isExpense ? '✓ Save Expense' : '✓ Claim Saved'}
          style={{
            fontSize: 13,
            fontWeight: '800',
            color: '#FFFFFF',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
